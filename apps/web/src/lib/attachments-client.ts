import { encryptBinaryForRecipients, encryptForRecipients } from "./openpgp-v6";

export interface EncryptedAttachmentUploadResult {
  attachmentId: string;
  r2ObjectKey: string;
  fileBytes: number;
  ciphertextSha256: string;
}

/**
 * FR-3.5b Client Pipeline:
 * 1. Encrypts file bytes + original filename strictly in browser memory (OpenPGP v6 SEIPDv2).
 * 2. Reserves a byte-exact R2 upload slot via `POST /api/v1/reports/:id/attachments/reserve`.
 * 3. Streams ciphertext directly to Cloudflare R2 via the SigV4 presigned PUT URL.
 * 4. Atomically commits the attachment via `POST /api/v1/reports/:id/attachments/commit`.
 */
export async function encryptAndUploadReportAttachment(params: {
  reportId: string;
  organizationId: string;
  fileName: string;
  mimeType?: string;
  fileBytes: Uint8Array;
  recipientPublicKeysArmored: string[];
}): Promise<EncryptedAttachmentUploadResult> {
  const { ciphertextBytes, ciphertextSha256, encryptedFileKeyPacket } = await encryptBinaryForRecipients({
    bytes: params.fileBytes,
    fileName: params.fileName,
    mimeType: params.mimeType || "application/octet-stream",
    recipientPublicKeysArmored: params.recipientPublicKeysArmored,
  });
  const encryptedFilename = await encryptForRecipients({
    plaintext: params.fileName,
    recipientPublicKeysArmored: params.recipientPublicKeysArmored,
  });

  const reserveRes = await fetch(
    `/api/v1/reports/${encodeURIComponent(params.reportId)}/attachments/reserve`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "x-organization-id": params.organizationId,
      },
      body: JSON.stringify({
        exactCiphertextBytes: ciphertextBytes.byteLength,
        ciphertextSha256,
      }),
    },
  );
  if (!reserveRes.ok) {
    const err = await reserveRes.json().catch(() => null);
    throw new Error(err?.message || `Failed to reserve R2 upload slot (HTTP ${reserveRes.status}).`);
  }
  const reservation = (await reserveRes.json()) as {
    reservationId: string;
    r2ObjectKey: string;
    uploadUrl: string;
    requiredHeaders: Record<string, string>;
  };

  const putRes = await fetch(reservation.uploadUrl, {
    method: "PUT",
    headers: reservation.requiredHeaders,
    body: new Blob([ciphertextBytes as BlobPart], { type: "application/octet-stream" }),
  });
  if (!putRes.ok) {
    throw new Error(`Direct R2 ciphertext upload failed (HTTP ${putRes.status}).`);
  }

  const commitRes = await fetch(
    `/api/v1/reports/${encodeURIComponent(params.reportId)}/attachments/commit`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "x-organization-id": params.organizationId,
      },
      body: JSON.stringify({
        reservationId: reservation.reservationId,
        originalFilenameCiphertext: encryptedFilename.armored,
        encryptedFileKeyPacket,
      }),
    },
  );
  if (!commitRes.ok) {
    const err = await commitRes.json().catch(() => null);
    throw new Error(err?.message || `Failed to commit encrypted attachment (HTTP ${commitRes.status}).`);
  }
  const committed = (await commitRes.json()) as {
    attachment: { id: string; r2ObjectKey: string; fileBytes: number; ciphertextSha256: string };
  };

  return {
    attachmentId: committed.attachment.id,
    r2ObjectKey: committed.attachment.r2ObjectKey,
    fileBytes: committed.attachment.fileBytes,
    ciphertextSha256: committed.attachment.ciphertextSha256,
  };
}
