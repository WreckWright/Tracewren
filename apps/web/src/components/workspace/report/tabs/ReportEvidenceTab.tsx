"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ActionIcon, Alert, Box, Button, Card, Group, PasswordInput, Stack, Text, Textarea } from "@mantine/core";
import { DownloadIcon } from "../../icons";
import { encryptAndUploadReportAttachment } from "@/lib/attachments-client";
import { decryptBinaryAttachment, parseProgramKeyringArmor } from "@/lib/openpgp-v6";

export interface ReportAttachmentItem {
  id: string;
  reportId: string;
  fileBytes: number;
  ciphertextSha256: string;
  originalFilenameCiphertext: string | null;
  encryptedFileKeyPacket: string | null;
  downloadUrl: string | null;
  createdAt: string;
}

interface ReportEvidenceTabProps {
  reportId?: string;
  organizationId?: string | null;
  programSlug?: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function ReportEvidenceTab({ reportId, organizationId, programSlug }: ReportEvidenceTabProps) {
  const [attachments, setAttachments] = useState<ReportAttachmentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [privateKeyArmored, setPrivateKeyArmored] = useState("");
  const [passphrase, setPassphrase] = useState("");

  const fetchAttachments = useCallback(async () => {
    if (!reportId || !organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/attachments`, {
        method: "GET",
        credentials: "include",
        headers: { "x-organization-id": organizationId },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message || `Unable to load attachments (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as ReportAttachmentItem[];
      setAttachments(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load encrypted attachments.");
    } finally {
      setLoading(false);
    }
  }, [reportId, organizationId]);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void fetchAttachments();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAttachments]);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !reportId || !organizationId) return;
    setUploading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const slug = programSlug?.trim();
      if (!slug) {
        throw new Error("Program slug is required to fetch recipient OpenPGP v6 keys before encrypting.");
      }
      const keyringRes = await fetch(`/api/v1/programs/${encodeURIComponent(slug)}/pgp-key.asc`, {
        credentials: "include",
      });
      if (!keyringRes.ok) {
        throw new Error(`Could not load program keyring (HTTP ${keyringRes.status}).`);
      }
      const { publicKeys } = parseProgramKeyringArmor(await keyringRes.text());
      if (publicKeys.length === 0) {
        throw new Error("No active OpenPGP v6 recipient keys found for this program.");
      }
      const fileBytes = new Uint8Array(await file.arrayBuffer());
      const uploaded = await encryptAndUploadReportAttachment({
        reportId,
        organizationId,
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        fileBytes,
        recipientPublicKeysArmored: publicKeys,
      });
      setStatusMessage(
        `Encrypted & uploaded ${file.name} (${formatBytes(uploaded.fileBytes)}, SHA-256 ${uploaded.ciphertextSha256.slice(0, 12)}...).`,
      );
      await fetchAttachments();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Encrypted attachment upload failed.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleDownloadAndDecrypt = async (att: ReportAttachmentItem) => {
    if (!att.downloadUrl) {
      setError("Download URL is unavailable for your role on this report.");
      return;
    }
    if (!privateKeyArmored.trim() || !passphrase) {
      setError("Provide your OpenPGP v6 private key and passphrase below to decrypt this attachment locally.");
      return;
    }
    setDownloadingId(att.id);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(att.downloadUrl);
      if (!res.ok) {
        throw new Error(`Ciphertext download failed (HTTP ${res.status}).`);
      }
      const ciphertextBytes = new Uint8Array(await res.arrayBuffer());
      const { bytes, fileName, mimeType } = await decryptBinaryAttachment({
        ciphertextBytes,
        ciphertextSha256: att.ciphertextSha256,
        encryptedFileKeyPacket: att.encryptedFileKeyPacket || "",
        privateKeyArmored,
        passphrase,
      });
      const blob = new Blob([bytes as BlobPart], { type: mimeType || "application/octet-stream" });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName || `attachment-${att.id.slice(0, 8)}.bin`;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
      setStatusMessage(`Verified SHA-256 and decrypted ${anchor.download} locally in browser memory.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Attachment decryption failed.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <Stack gap="md">
      <Text size="md" fw={700} style={{ color: "var(--text-primary)" }}>
        Encrypted Evidence Vault (Class B Binary Storage)
      </Text>
      <Text size="sm" c="dimmed">
        Attachments are encrypted in your browser (OpenPGP v6 SEIPDv2) before direct R2 upload and decrypted locally after download.
      </Text>

      {error && (
        <Alert color="red" variant="light" title="Evidence Vault Error" role="alert">
          {error}
        </Alert>
      )}
      {statusMessage && (
        <Alert color="teal" variant="light" title="Cryptographic Operation Complete" role="status">
          {statusMessage}
        </Alert>
      )}

      {!reportId || !organizationId ? (
        <Card p="md" radius="sm" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-subtle)", maxWidth: 640 }}>
          <Text size="sm" c="dimmed">
            Select a persisted report to view or upload encrypted attachments.
          </Text>
        </Card>
      ) : (
        <Stack gap="md" style={{ maxWidth: 680 }}>
          <Card p="md" radius="sm" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-subtle)" }}>
            <Stack gap="xs">
              <Text size="sm" fw={600}>
                Upload Encrypted Attachment (FR-3.5b)
              </Text>
              <input
                type="file"
                aria-label="Upload encrypted evidence attachment"
                disabled={uploading}
                onChange={(e) => void handleFileUpload(e)}
                style={{ maxWidth: "100%", width: "100%" }}
              />
              {uploading && (
                <Text size="xs" c="teal">
                  Encrypting in browser and uploading ciphertext directly to R2...
                </Text>
              )}
            </Stack>
          </Card>

          <Card p="md" radius="sm" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-subtle)" }}>
            <Stack gap="xs">
              <Group justify="space-between" align="center">
                <Text size="sm" fw={600}>
                  Stored Ciphertext Attachments ({attachments.length})
                </Text>
                <Button size="xs" variant="subtle" color="teal" loading={loading} onClick={() => void fetchAttachments()}>
                  Refresh
                </Button>
              </Group>

              {attachments.length === 0 ? (
                <Text size="xs" c="dimmed">
                  No encrypted attachments have been uploaded to this report yet.
                </Text>
              ) : (
                attachments.map((att) => (
                  <Box
                    key={att.id}
                    p="xs"
                    style={{
                      backgroundColor: "var(--surface-subtle)",
                      borderRadius: 6,
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Group justify="space-between" wrap="wrap" gap="xs">
                      <Box style={{ minWidth: 0 }}>
                        <Text size="xs" fw={600} style={{ overflowWrap: "anywhere" }}>
                          Encrypted File · {formatBytes(att.fileBytes)}
                        </Text>
                        <Text size="10px" c="dimmed" style={{ overflowWrap: "anywhere" }}>
                          SHA-256 {att.ciphertextSha256.slice(0, 16)}… · {new Date(att.createdAt).toLocaleString()}
                        </Text>
                      </Box>
                      {att.downloadUrl ? (
                        <ActionIcon
                          variant="subtle"
                          color="teal"
                          loading={downloadingId === att.id}
                          onClick={() => void handleDownloadAndDecrypt(att)}
                          aria-label={`Download and decrypt attachment ${att.id}`}
                          style={{ minWidth: "var(--target-min-height)", minHeight: "var(--target-min-height)" }}
                        >
                          <DownloadIcon size={16} />
                        </ActionIcon>
                      ) : (
                        <Text size="10px" c="dimmed">
                          Metadata only
                        </Text>
                      )}
                    </Group>
                  </Box>
                ))
              )}
            </Stack>
          </Card>

          {attachments.some((a) => Boolean(a.downloadUrl)) && (
            <Card p="md" radius="sm" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-subtle)" }}>
              <Stack gap="xs">
                <Text size="sm" fw={600}>
                  Local Decryption Key (Browser Memory Only)
                </Text>
                <Textarea
                  label="OpenPGP v6 Private Key"
                  placeholder="-----BEGIN PGP PRIVATE KEY BLOCK-----"
                  minRows={2}
                  value={privateKeyArmored}
                  onChange={(e) => setPrivateKeyArmored(e.currentTarget.value)}
                />
                <PasswordInput
                  label="Private Key Passphrase"
                  placeholder="Enter key passphrase to decrypt downloads locally"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.currentTarget.value)}
                />
              </Stack>
            </Card>
          )}
        </Stack>
      )}
    </Stack>
  );
}
