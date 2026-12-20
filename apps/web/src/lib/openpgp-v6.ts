import type * as OpenPgpModule from "openpgp";

async function loadOpenPgp(): Promise<typeof OpenPgpModule> {
  return import("openpgp");
}

function getV6Config(openpgp: typeof OpenPgpModule): OpenPgpModule.PartialConfig {
  return {
    v6Keys: true,
    aeadProtect: true,
    s2kType: openpgp.enums.s2k.argon2,
    s2kArgon2Params: { passes: 3, parallelism: 4, memoryExponent: 16 },
    preferredCompressionAlgorithm: openpgp.enums.compression.uncompressed,
  };
}

export interface GeneratedV6Keypair {
  publicKeyArmored: string;
  privateKeyArmored: string;
  fingerprint: string;
  createdAt: string;
}

export interface GuestRecoveryPackage {
  version: 1;
  format: "openpgp-symenc-seipdv2";
  report_id: string;
  guest_actor_id: string;
  key_fingerprint: string;
  encrypted_recovery_bundle: string;
}

export interface GuestRecoveryBundleInner {
  report_id: string;
  guest_actor_id: string;
  access_token: string;
  armored_private_key: string;
}

/**
 * Generates an RFC 9580 v6 Curve25519 keypair in the browser with Argon2id S2K secret protection (FR-3.1, FR-3.2).
 */
export async function generateOpenPgpV6Keypair(params: {
  name: string;
  email: string;
  passphrase: string;
}): Promise<GeneratedV6Keypair> {
  if (!params.passphrase || params.passphrase.length < 8) {
    throw new Error("Passphrase must be at least 8 characters long.");
  }

  const openpgp = await loadOpenPgp();
  const v6Cfg = getV6Config(openpgp);
  const { privateKey, publicKey } = await openpgp.generateKey({
    type: "curve25519",
    userIDs: [{ name: params.name, email: params.email }],
    passphrase: params.passphrase,
    format: "armored",
    config: v6Cfg,
  });

  const parsedPublic = await openpgp.readKey({ armoredKey: publicKey });
  const fingerprint = parsedPublic.getFingerprint().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(fingerprint)) {
    throw new Error("Generated OpenPGP key did not produce a valid 64-hex RFC 9580 v6 SHA-256 fingerprint.");
  }

  return {
    publicKeyArmored: publicKey,
    privateKeyArmored: privateKey,
    fingerprint,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Executes a real in-browser cryptographic test-decryption challenge against the offline
 * Master Recovery Keypair (FR-3.6): encrypts a random 32-byte nonce to the public key,
 * unlocks the armored private key with the supplied passphrase, decrypts, verifies exact
 * byte equality, and zeroizes temporary buffers.
 */
export async function runRecoveryKeyDecryptionChallenge(params: {
  publicKeyArmored: string;
  privateKeyArmored: string;
  passphrase: string;
}): Promise<boolean> {
  const challengeBytes = new Uint8Array(32);
  let decryptedBytes: Uint8Array | null = null;
  try {
    const openpgp = await loadOpenPgp();
    const v6Cfg = getV6Config(openpgp);
    globalThis.crypto.getRandomValues(challengeBytes);
    const pubKey = await openpgp.readKey({ armoredKey: params.publicKeyArmored });
    const message = await openpgp.createMessage({ binary: challengeBytes });
    const encrypted = await openpgp.encrypt({
      message,
      encryptionKeys: pubKey,
      format: "binary",
      config: v6Cfg,
    });

    const encryptedPrivKey = await openpgp.readPrivateKey({ armoredKey: params.privateKeyArmored });
    const unlockedPrivKey = await openpgp.decryptKey({
      privateKey: encryptedPrivKey,
      passphrase: params.passphrase,
    });

    const parsedMessage = await openpgp.readMessage({ binaryMessage: encrypted as Uint8Array });
    const result = await openpgp.decrypt({
      message: parsedMessage,
      decryptionKeys: unlockedPrivKey,
      format: "binary",
      config: v6Cfg,
    });

    decryptedBytes = result.data as Uint8Array;
    if (decryptedBytes.length !== challengeBytes.length) return false;
    let diff = 0;
    for (let i = 0; i < challengeBytes.length; i++) {
      diff |= challengeBytes[i] ^ decryptedBytes[i];
    }
    return diff === 0;
  } catch {
    return false;
  } finally {
    challengeBytes.fill(0);
    if (decryptedBytes) decryptedBytes.fill(0);
  }
}

/**
 * Encrypts a UTF-8 plaintext for all Class B recipients using RFC 9580 v6 PKESK + SEIPDv2 AEAD
 * without compression (FR-3.3a, FR-6.3), and computes the SHA-256 of the SEIPDv2 packet body.
 */
export async function encryptForRecipients(params: {
  plaintext: string;
  recipientPublicKeysArmored: string[];
}): Promise<{ armored: string; seipdv2BodySha256: string }> {
  if (params.recipientPublicKeysArmored.length === 0) {
    throw new Error("At least one recipient public key is required.");
  }
  const openpgp = await loadOpenPgp();
  const v6Cfg = getV6Config(openpgp);
  const encryptionKeys = await Promise.all(
    params.recipientPublicKeysArmored.map((armoredKey) => openpgp.readKey({ armoredKey })),
  );
  const message = await openpgp.createMessage({ text: params.plaintext });
  const armored = String(
    await openpgp.encrypt({
      message,
      encryptionKeys,
      format: "armored",
      config: v6Cfg,
    }),
  );

  const seipdv2BodySha256 = await computeSeipdv2BodySha256(armored);
  return { armored, seipdv2BodySha256 };
}

/**
 * Computes SHA-256 over the SEIPDv2 (Tag 18, v2) packet body bytes of an armored OpenPGP message.
 */
export async function computeSeipdv2BodySha256(armoredMessage: string): Promise<string> {
  const openpgp = await loadOpenPgp();
  const parsed = await openpgp.readMessage({ armoredMessage });
  const seipdPacket = parsed.packets.find(
    (p) => (p.constructor as { tag?: number }).tag === openpgp.enums.packet.symEncryptedIntegrityProtectedData,
  );
  if (!seipdPacket) {
    throw new Error("Encrypted message does not contain a SEIPDv2 packet.");
  }
  const bodyBytes = seipdPacket.write();
  const hashBuf = await globalThis.crypto.subtle.digest("SHA-256", new Uint8Array(bodyBytes));
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Decrypts `encrypted_guest_credentials_armored` returned by POST /api/reports/submit in memory (FR-1.6b).
 */
export async function decryptGuestCredentialsArmored(params: {
  armoredCredentials: string;
  privateKeyArmored: string;
  passphrase: string;
}): Promise<{ report_id: string; guest_actor_id: string; access_token: string }> {
  const openpgp = await loadOpenPgp();
  const encryptedPriv = await openpgp.readPrivateKey({ armoredKey: params.privateKeyArmored });
  const decryptionKeys = await openpgp.decryptKey({
    privateKey: encryptedPriv,
    passphrase: params.passphrase,
  });
  const message = await openpgp.readMessage({ armoredMessage: params.armoredCredentials });
  const { data } = await openpgp.decrypt({ message, decryptionKeys, format: "utf8" });
  return JSON.parse(String(data));
}

/**
 * Builds an RFC 9580 OpenPGP v6 password-encrypted `.bbt-recovery.json` Guest Recovery Package (FR-1.6c).
 */
export async function createGuestRecoveryPackage(params: {
  reportId: string;
  guestActorId: string;
  keyFingerprint: string;
  accessToken: string;
  privateKeyArmored: string;
  passphrase: string;
}): Promise<GuestRecoveryPackage> {
  const openpgp = await loadOpenPgp();
  const v6Cfg = getV6Config(openpgp);
  const inner: GuestRecoveryBundleInner = {
    report_id: params.reportId,
    guest_actor_id: params.guestActorId,
    access_token: params.accessToken,
    armored_private_key: params.privateKeyArmored,
  };
  const message = await openpgp.createMessage({ text: JSON.stringify(inner) });
  const encryptedBundle = String(
    await openpgp.encrypt({
      message,
      passwords: [params.passphrase],
      format: "armored",
      config: v6Cfg,
    }),
  );
  return {
    version: 1,
    format: "openpgp-symenc-seipdv2",
    report_id: params.reportId,
    guest_actor_id: params.guestActorId,
    key_fingerprint: params.keyFingerprint,
    encrypted_recovery_bundle: encryptedBundle,
  };
}

/**
 * Decrypts a `.bbt-recovery.json` Guest Recovery Package strictly in local browser memory (FR-1.6e).
 */
export async function decryptGuestRecoveryPackage(
  pkg: GuestRecoveryPackage,
  passphrase: string,
): Promise<GuestRecoveryBundleInner> {
  const openpgp = await loadOpenPgp();
  const message = await openpgp.readMessage({ armoredMessage: pkg.encrypted_recovery_bundle });
  const { data } = await openpgp.decrypt({
    message,
    passwords: [passphrase],
    format: "utf8",
  });
  const inner = JSON.parse(String(data)) as GuestRecoveryBundleInner;
  if (inner.report_id !== pkg.report_id || inner.guest_actor_id !== pkg.guest_actor_id) {
    throw new Error("Recovery package inner metadata does not match outer report/actor binding.");
  }
  return inner;
}

/**
 * Splits a multi-key program keyring (`/api/v1/programs/:slug/pgp-key.asc`) into individual
 * ASCII-armored OpenPGP public key blocks and parses `recipient_set_version` if present.
 */
export function parseProgramKeyringArmor(keyringText: string): {
  publicKeys: string[];
  recipientSetVersion: number | null;
} {
  const versionMatch = keyringText.match(/recipient_set_version=(\d+)/);
  const recipientSetVersion = versionMatch ? parseInt(versionMatch[1], 10) : null;
  const blocks =
    keyringText.match(/-----BEGIN PGP PUBLIC KEY BLOCK-----[\s\S]*?-----END PGP PUBLIC KEY BLOCK-----/g) ?? [];
  return { publicKeys: blocks, recipientSetVersion };
}

/** Returns true if the given string is an ASCII-armored OpenPGP encrypted message. */
export function isArmoredPgpMessage(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.trim().startsWith("-----BEGIN PGP MESSAGE-----");
}

/**
 * Decrypts an ASCII-armored OpenPGP v6 message strictly in browser memory (FR-5.1).
 * Never sends the private key or passphrase over the network.
 */
export async function decryptArmoredOpenPgpText(params: {
  armoredMessage: string;
  privateKeyArmored: string;
  passphrase: string;
}): Promise<string> {
  const openpgp = await loadOpenPgp();
  const encryptedPriv = await openpgp.readPrivateKey({ armoredKey: params.privateKeyArmored });
  const decryptionKeys = encryptedPriv.isDecrypted()
    ? encryptedPriv
    : await openpgp.decryptKey({
        privateKey: encryptedPriv,
        passphrase: params.passphrase,
      });
  const message = await openpgp.readMessage({ armoredMessage: params.armoredMessage });
  const { data } = await openpgp.decrypt({
    message,
    decryptionKeys,
    format: "utf8",
  });
  return String(data);
}

/** Computes lowercase hex SHA-256 over a UTF-8 string using WebCrypto. */
export async function computeUtf8Sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type GuestMutationAction =
  | "POST_COMMENT"
  | "WITHDRAW_REPORT"
  | "VERIFIED_RESEARCHER"
  | "RETEST_FAILED"
  | "ROTATE_GUEST_TOKEN";

export interface GuestPopPayloadInput {
  reportId: string;
  stateVersion: number;
  action: GuestMutationAction;
  remediationRecordId?: string | null;
  payloadSha256: string;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
}

/**
 * Produces the canonical RFC 8785 JCS JSON string matching the backend verifier (`FR-1.6f`).
 */
export function buildCanonicalGuestPopMessage(input: GuestPopPayloadInput): string {
  // Keys are emitted in exact UTF-16 lexicographical order per RFC 8785 JCS.
  return JSON.stringify({
    action: input.action,
    expires_at: input.expiresAt,
    issued_at: input.issuedAt,
    nonce: input.nonce.toLowerCase(),
    payload_sha256: input.payloadSha256.toLowerCase(),
    protocol: "bbt-guest-pop-v1",
    remediation_record_id: input.remediationRecordId ?? null,
    report_id: input.reportId,
    state_version: input.stateVersion,
  });
}

/**
 * Generates a 128-bit (32 hex char) random nonce using WebCrypto CSPRNG.
 */
export function generateGuestNonceHex(): string {
  const buf = new Uint8Array(16);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Signs a canonical Guest Proof-of-Possession payload with the guest's RFC 9580 v6
 * Ed25519 private key in browser memory and returns the detached ASCII-armored signature
 * suitable for the `X-Guest-Signature` header (`FR-1.6e–f`).
 */
export async function signGuestPopPayload(params: {
  privateKeyArmored: string;
  passphrase: string;
  payload: GuestPopPayloadInput;
}): Promise<{ canonicalPayload: string; detachedSignatureArmor: string }> {
  const openpgp = await loadOpenPgp();
  const v6Cfg = getV6Config(openpgp);
  const encryptedPriv = await openpgp.readPrivateKey({ armoredKey: params.privateKeyArmored });
  const signingKeys = encryptedPriv.isDecrypted()
    ? encryptedPriv
    : await openpgp.decryptKey({
        privateKey: encryptedPriv,
        passphrase: params.passphrase,
      });

  const canonicalPayload = buildCanonicalGuestPopMessage(params.payload);
  const message = await openpgp.createMessage({ text: canonicalPayload });
  const detachedSignatureArmor = String(
    await openpgp.sign({
      message,
      signingKeys,
      detached: true,
      format: "armored",
      config: v6Cfg,
    }),
  );

  return { canonicalPayload, detachedSignatureArmor };
}
