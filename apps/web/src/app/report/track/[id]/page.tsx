"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Alert,
  Badge,
  Box,
  Button,
  Container,
  Divider,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import {
  decryptArmoredOpenPgpText,
  decryptGuestCredentialsArmored,
  encryptForRecipients,
  generateGuestNonceHex,
  isArmoredPgpMessage,
  parseProgramKeyringArmor,
  signGuestPopPayload,
} from "@/lib/openpgp-v6";
import { listEncryptedKeys } from "@/lib/key-vault";
import { SafeMarkdown } from "@/components/SafeMarkdown";

interface GuestDiscussion {
  id: string;
  senderActorType: string;
  lane: string;
  encryptedBody: string;
  createdAt: string;
}

interface GuestRemediation {
  id: string;
  attemptNo: number;
  status: string;
  commitSha?: string | null;
  deploymentEnv?: string | null;
  deployedVersion?: string | null;
}

interface GuestReportPayload {
  id: string;
  displayId?: string | null;
  state: string;
  stateVersion: number;
  program: { slug: string };
  guestPublicKey: string;
  cvssScore?: number | null;
  cvssVector?: string | null;
  titleCiphertext: string;
  encryptedPayload: string;
  discussions?: GuestDiscussion[];
  remediations?: GuestRemediation[];
}

const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export default function GuestReportTrackPage() {
  const params = useParams<{ id: string }>();
  const reportId = typeof params?.id === "string" ? params.id : "";

  const [accessToken, setAccessToken] = useState("");
  const [privateKeyArmored, setPrivateKeyArmored] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [report, setReport] = useState<GuestReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [decryptedTitle, setDecryptedTitle] = useState<string | null>(null);
  const [decryptedBody, setDecryptedBody] = useState<string | null>(null);
  const [decryptedComments, setDecryptedComments] = useState<Record<string, string>>({});

  const [commentText, setCommentText] = useState("");
  const [retestNotes, setRetestNotes] = useState("");
  const [mutating, setMutating] = useState(false);

  const loadReport = useCallback(
    async (tokenToUse: string) => {
      if (!reportId || !tokenToUse.trim()) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/guest`, {
          method: "GET",
          headers: { "X-Guest-Token": tokenToUse.trim() },
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.message || `Failed to load guest report (HTTP ${res.status}).`);
        }
        setReport(data as GuestReportPayload);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load guest report.");
      } finally {
        setLoading(false);
      }
    },
    [reportId],
  );

  // FR-1.6a / FR-1.6b: Extract #token= from URI fragment, scrub immediately via history.replaceState,
  // and load the guest's Argon2id-protected OpenPGP v6 private key from IndexedDB (zero sessionStorage).
  useEffect(() => {
    if (typeof window === "undefined" || !reportId) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      let initialToken = "";

      const rawHash = window.location.hash || "";
      if (rawHash) {
        const hashParams = new URLSearchParams(rawHash.replace(/^#/, ""));
        const hashToken = hashParams.get("token")?.trim() || "";
        if (hashToken) {
          initialToken = hashToken;
        }
        // FR-1.6d: scrub to the bare pathname (no fragment, no query) before anything else runs.
        window.history.replaceState(null, "", window.location.pathname);
      }

      if (initialToken) {
        setAccessToken(initialToken);
        void loadReport(initialToken);
      }

      void listEncryptedKeys(`guest:${reportId}`)
        .then((records) => {
          if (!cancelled && records.length > 0 && records[0].privateKeyArmored) {
            setPrivateKeyArmored(records[0].privateKeyArmored);
          }
        })
        .catch(() => {
          // IndexedDB may be unavailable in restricted contexts; user can still paste their key manually.
        });
    });
    return () => {
      cancelled = true;
    };
  }, [reportId, loadReport]);

  const handleDecryptAll = async () => {
    if (!report || !privateKeyArmored.trim() || !passphrase) return;
    setError(null);
    try {
      const nextTitle = isArmoredPgpMessage(report.titleCiphertext)
        ? await decryptArmoredOpenPgpText({
            armoredMessage: report.titleCiphertext,
            privateKeyArmored,
            passphrase,
          })
        : report.titleCiphertext;
      const nextBody = isArmoredPgpMessage(report.encryptedPayload)
        ? await decryptArmoredOpenPgpText({
            armoredMessage: report.encryptedPayload,
            privateKeyArmored,
            passphrase,
          })
        : report.encryptedPayload;
      const nextComments: Record<string, string> = {};
      for (const msg of report.discussions ?? []) {
        if (isArmoredPgpMessage(msg.encryptedBody)) {
          nextComments[msg.id] = await decryptArmoredOpenPgpText({
            armoredMessage: msg.encryptedBody,
            privateKeyArmored,
            passphrase,
          });
        }
      }
      setDecryptedTitle(nextTitle);
      setDecryptedBody(nextBody);
      setDecryptedComments(nextComments);
      setStatusMessage("Decrypted report and discussion thread strictly in browser memory.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Decryption failed.");
    }
  };

  const executeSignedMutation = async (
    action: "POST_COMMENT" | "WITHDRAW_REPORT" | "VERIFIED_RESEARCHER" | "RETEST_FAILED",
    options?: { plaintextBody?: string; remediationRecordId?: string },
  ) => {
    if (!report) return;
    if (!privateKeyArmored.trim() || !passphrase) {
      setError("Unlock your guest OpenPGP v6 private key and passphrase to sign this action.");
      return;
    }
    setMutating(true);
    setError(null);
    setStatusMessage(null);
    try {
      const nonce = generateGuestNonceHex();
      const now = new Date();
      const issuedAt = now.toISOString();
      const expiresAt = new Date(now.getTime() + 4 * 60 * 1000).toISOString();
      let encryptedBody: string | undefined;
      let payloadSha256 = EMPTY_SHA256;
      if (options?.plaintextBody) {
        const keyringResponse = await fetch(`/api/v1/programs/${encodeURIComponent(report.program.slug)}/pgp-key.asc`);
        if (!keyringResponse.ok) throw new Error(`Could not load the current program recipient keyring (HTTP ${keyringResponse.status}).`);
        const keyring = parseProgramKeyringArmor(await keyringResponse.text());
        if (keyring.recipientSetVersion == null || keyring.publicKeys.length === 0 || !report.guestPublicKey) {
          throw new Error("The current program recipient keyring or guest key is unavailable.");
        }
        const encrypted = await encryptForRecipients({
          plaintext: options.plaintextBody,
          recipientPublicKeysArmored: [...keyring.publicKeys, report.guestPublicKey],
        });
        encryptedBody = encrypted.armored;
        payloadSha256 = encrypted.seipdv2BodySha256;
      }

      const { detachedSignatureArmor } = await signGuestPopPayload({
        privateKeyArmored,
        passphrase,
        payload: {
          reportId: report.id,
          stateVersion: report.stateVersion,
          action,
          remediationRecordId: options?.remediationRecordId ?? null,
          payloadSha256,
          nonce,
          issuedAt,
          expiresAt,
        },
      });

      const res = await fetch(`/api/v1/reports/${encodeURIComponent(report.id)}/guest/mutate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Guest-Token": accessToken.trim(),
          "X-Guest-Signature": detachedSignatureArmor,
        },
        body: JSON.stringify({
          action,
          stateVersion: report.stateVersion,
          remediationRecordId: options?.remediationRecordId,
          encryptedBody,
          payloadSha256,
          nonce,
          issuedAt,
          expiresAt,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || `Mutation ${action} failed (HTTP ${res.status}).`);
      }
      setCommentText("");
      setStatusMessage(`Signed action ${action} accepted by server.`);
      await loadReport(accessToken);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Signed guest action failed.");
    } finally {
      setMutating(false);
    }
  };

  const handleRotateToken = async () => {
    if (!reportId || !privateKeyArmored.trim() || !passphrase) {
      setError("Your guest OpenPGP v6 private key and passphrase are required to rotate the bearer token.");
      return;
    }
    setMutating(true);
    setError(null);
    setStatusMessage(null);
    try {
      const stateVersion = report?.stateVersion ?? 1;
      const nonce = generateGuestNonceHex();
      const now = new Date();
      const issuedAt = now.toISOString();
      const expiresAt = new Date(now.getTime() + 4 * 60 * 1000).toISOString();

      const { detachedSignatureArmor } = await signGuestPopPayload({
        privateKeyArmored,
        passphrase,
        payload: {
          reportId,
          stateVersion,
          action: "ROTATE_GUEST_TOKEN",
          remediationRecordId: null,
          payloadSha256: EMPTY_SHA256,
          nonce,
          issuedAt,
          expiresAt,
        },
      });

      // FR-1.6e: Signature-only rotation — zero bearer token required
      const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/guest-token/rotate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Guest-Signature": detachedSignatureArmor,
        },
        body: JSON.stringify({
          stateVersion,
          payloadSha256: EMPTY_SHA256,
          nonce,
          issuedAt,
          expiresAt,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.message || `Token rotation failed (HTTP ${res.status}).`);
      }

      const rotated = await decryptGuestCredentialsArmored({
        armoredCredentials: data.encrypted_guest_credentials_armored,
        privateKeyArmored,
        passphrase,
      });
      setAccessToken(rotated.access_token);
      setStatusMessage("Guest bearer token rotated cryptographically via Ed25519 signature.");
      await loadReport(rotated.access_token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Token rotation failed.");
    } finally {
      setMutating(false);
    }
  };

  const latestRemediation = report?.remediations?.[0];

  return (
    <Box py={40} px="md" style={{ minHeight: "100vh", background: "var(--surface-canvas, #fafafa)" }}>
      <Container size="md">
        <Stack gap="lg">
          <Group justify="space-between" align="center" wrap="wrap">
            <Box>
              <Text size="xs" fw={700} tt="uppercase" c="teal">
                BugBountyTracker · Guest Report Tracker (FR-1.6e–f)
              </Text>
              <Title order={2} mt={4}>
                Report {report?.displayId || reportId}
              </Title>
            </Box>
            <Group gap="xs">
              <Button component={Link} href="/report/restore" variant="outline" size="xs" color="teal">
                Restore .bbt-recovery.json
              </Button>
              <Button component={Link} href="/programs" variant="subtle" size="xs" color="gray">
                Programs
              </Button>
            </Group>
          </Group>

          {error && (
            <Alert color="red" variant="light" title="Action Error">
              {error}
            </Alert>
          )}
          {statusMessage && (
            <Alert color="teal" variant="light" title="Cryptographic Action Verified">
              {statusMessage}
            </Alert>
          )}

          <Paper p="md" radius="md" withBorder>
            <Stack gap="sm">
              <Text size="sm" fw={700}>
                Guest Credentials &amp; Local OpenPGP v6 Key
              </Text>
              <Group align="flex-end" wrap="wrap">
                <TextInput
                  label="Guest Access Token"
                  placeholder="Loaded automatically from #token= or .bbt-recovery.json"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.currentTarget.value)}
                  style={{ flex: "1 1 200px", minWidth: 0, width: "100%" }}
                />
                <Button color="teal" loading={loading} onClick={() => void loadReport(accessToken)}>
                  Load Report
                </Button>
                <Button
                  variant="outline"
                  color="orange"
                  loading={mutating}
                  disabled={!privateKeyArmored.trim() || !passphrase}
                  onClick={() => void handleRotateToken()}
                >
                  Rotate Token (Signature-Only)
                </Button>
              </Group>

              <Textarea
                label="Guest OpenPGP v6 Private Key (.asc)"
                placeholder="-----BEGIN PGP PRIVATE KEY BLOCK-----"
                minRows={3}
                value={privateKeyArmored}
                onChange={(e) => setPrivateKeyArmored(e.currentTarget.value)}
              />
              <Group align="flex-end" wrap="wrap">
                <PasswordInput
                  label="Key Passphrase"
                  placeholder="Enter private key passphrase"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.currentTarget.value)}
                  style={{ flex: 1, minWidth: 220 }}
                />
                <Button
                  color="teal"
                  variant="light"
                  disabled={!report || !privateKeyArmored.trim() || !passphrase}
                  onClick={() => void handleDecryptAll()}
                >
                  Decrypt Report &amp; Comments
                </Button>
              </Group>
            </Stack>
          </Paper>

          {report && (
            <Paper p="lg" radius="md" withBorder data-testid="guest-report-view">
              <Stack gap="md">
                <Group justify="space-between" wrap="wrap">
                  <Group gap="xs">
                    <Badge color="teal" variant="light">
                      State: {report.state}
                    </Badge>
                    <Badge color="gray" variant="outline">
                      Version: {report.stateVersion}
                    </Badge>
                    {report.cvssScore != null && (
                      <Badge color="orange" variant="light">
                        CVSS {report.cvssScore}
                      </Badge>
                    )}
                  </Group>
                  <Button
                    size="xs"
                    color="red"
                    variant="subtle"
                    loading={mutating}
                    onClick={() => void executeSignedMutation("WITHDRAW_REPORT")}
                  >
                    Withdraw Report
                  </Button>
                </Group>

                <Title order={3}>
                  {decryptedTitle ??
                    (isArmoredPgpMessage(report.titleCiphertext)
                      ? "[Encrypted Title — Click Decrypt Report]"
                      : report.titleCiphertext)}
                </Title>

                <Box>
                  {decryptedBody ? (
                    <SafeMarkdown content={decryptedBody} />
                  ) : isArmoredPgpMessage(report.encryptedPayload) ? (
                    <Text size="sm" c="dimmed">
                      Encrypted OpenPGP v6 payload. Provide your private key and passphrase above to decrypt locally.
                    </Text>
                  ) : (
                    <SafeMarkdown content={report.encryptedPayload} />
                  )}
                </Box>

                {report.state === "RETEST_PENDING" && latestRemediation && (
                  <Paper p="md" radius="md" withBorder>
                    <Stack gap="xs">
                      <Text size="sm" fw={700}>
                        Remediation Attempt #{latestRemediation.attemptNo} Ready for Retest
                      </Text>
                      <Textarea
                        label="Retest verification notes"
                        value={retestNotes}
                        onChange={(event) => setRetestNotes(event.currentTarget.value)}
                        minRows={3}
                      />
                      <Group>
                        <Button
                          color="teal"
                          size="xs"
                          loading={mutating}
                          disabled={!retestNotes.trim()}
                          onClick={() =>
                            void executeSignedMutation("VERIFIED_RESEARCHER", {
                              remediationRecordId: latestRemediation.id,
                              plaintextBody: retestNotes.trim(),
                            })
                          }
                        >
                          Confirm Fix Verified
                        </Button>
                        <Button
                          color="orange"
                          variant="outline"
                          size="xs"
                          loading={mutating}
                          disabled={!retestNotes.trim()}
                          onClick={() =>
                            void executeSignedMutation("RETEST_FAILED", {
                              remediationRecordId: latestRemediation.id,
                              plaintextBody: retestNotes.trim(),
                            })
                          }
                        >
                          Report Retest Failed
                        </Button>
                      </Group>
                    </Stack>
                  </Paper>
                )}

                <Divider />

                <Stack gap="sm">
                  <Text size="sm" fw={700}>
                    Class B Discussion Thread
                  </Text>
                  {(report.discussions ?? []).map((msg) => (
                    <Paper key={msg.id} p="sm" radius="sm" withBorder>
                      <Group justify="space-between" mb={4}>
                        <Badge size="xs" color={msg.senderActorType === "HUNTER" ? "orange" : "teal"}>
                          {msg.senderActorType}
                        </Badge>
                        <Text size="xs" c="dimmed">
                          {msg.createdAt}
                        </Text>
                      </Group>
                      <SafeMarkdown content={decryptedComments[msg.id] ?? msg.encryptedBody} />
                    </Paper>
                  ))}

                  <Textarea
                    label="Post Signed Follow-Up Comment"
                    placeholder="Write your follow-up note (Markdown supported, sanitized via FR-8.1)"
                    minRows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.currentTarget.value)}
                  />
                  <Group justify="flex-end">
                    <Button
                      color="teal"
                      loading={mutating}
                      disabled={!commentText.trim()}
                      onClick={() =>
                        void executeSignedMutation("POST_COMMENT", {
                          plaintextBody: commentText.trim(),
                        })
                      }
                    >
                      Sign &amp; Post Comment
                    </Button>
                  </Group>
                </Stack>
              </Stack>
            </Paper>
          )}
        </Stack>
      </Container>
    </Box>
  );
}
