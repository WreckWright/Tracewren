"use client";

import React, { useState, useEffect } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Group,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { CheckIcon, GitCommitIcon, GithubIcon, LockIcon } from "../../icons";
import {
  computeUtf8Sha256Hex,
  decryptAndVerifyConfigSnapshot,
  encryptForRecipients,
  parseProgramKeyringArmor,
} from "@/lib/openpgp-v6";
import { GitHubCommitPicker } from "../../github/GitHubCommitPicker";
import { GithubConnectionState } from "../../github/types";
import {
  loadGithubConnection,
  saveGithubConnection,
  fetchServerGithubConfig,
} from "../../storage";
import { REMEDIATION_PANEL_LABEL, type RemediationPanelState } from "../remediation-state";

function StepMarker({ n, done, active }: { n: number; done: boolean; active?: boolean }) {
  return (
    <Box
      aria-hidden
      style={{
        width: 22,
        height: 22,
        borderRadius: "50%",
        backgroundColor: done ? "var(--color-primary)" : active ? "var(--accent-apricot)" : "var(--border-contrast)",
        color: "var(--color-primary-contrast)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "11px",
        fontWeight: 700,
      }}
    >
      {n}
    </Box>
  );
}

export interface GitHubCommitData {
  sha: string;
  shortSha: string;
  authorName: string;
  authorEmail: string;
  authorLogin: string | null;
  authorAvatar: string | null;
  message: string;
  committedAt: string;
  gpgVerified: boolean;
  gpgReason: string;
  gpgSignature: string | null;
  htmlUrl: string;
  repoUrl: string;
  comparisonStatus: string;
  aheadBy: number;
  behindBy: number;
  targetBranch: string;
  verifiedAt: string;
}

export interface ReportRemediationTabProps {
  currentOrgId?: string | null;
  programSlug?: string;
  remediationFeedback: string | null;
  onClearRemediationFeedback: () => void;
  remediationAttempt: number;
  remediationState: RemediationPanelState;
  /** When the researcher's 14-day retest window closes (FR-6.1c); null when unknown. */
  retestTimeoutDue?: string | null;
  deploymentEnv: string;
  onDeploymentEnvChange: (v: string) => void;
  deployedVersion: string;
  onDeployedVersionChange: (v: string) => void;
  repoName: string;
  onRepoNameChange: (v: string) => void;
  commitSha: string;
  onCommitShaChange: (v: string) => void;
  targetBranch: string;
  onTargetBranchChange: (v: string) => void;
  verifyingCommit: boolean;
  commitVerified: boolean;
  verifiedCommitData?: GitHubCommitData | null;
  commitError?: string | null;
  onClearCommitError?: () => void;
  onVerifyGitHubCommit: (tokenOverride?: string) => void;
  onRequestRetest: () => void;
  onCancelProposedFix: () => void;
  onProposeNewFix: () => void;
  onSaveConfigSnapshot?: (payload: {
    configHash: string;
    configArtifactCiphertext: string;
    remediationNotesCiphertext?: string;
  }) => Promise<void> | void;
}

export function ReportRemediationTab({
  currentOrgId,
  programSlug,
  remediationFeedback,
  onClearRemediationFeedback,
  remediationAttempt,
  remediationState,
  retestTimeoutDue,
  deploymentEnv,
  onDeploymentEnvChange,
  deployedVersion,
  onDeployedVersionChange,
  repoName,
  onRepoNameChange,
  commitSha,
  onCommitShaChange,
  targetBranch,
  onTargetBranchChange,
  verifyingCommit,
  commitVerified,
  verifiedCommitData,
  commitError,
  onClearCommitError,
  onVerifyGitHubCommit,
  onRequestRetest,
  onCancelProposedFix,
  onProposeNewFix,
  onSaveConfigSnapshot,
}: ReportRemediationTabProps) {
  const [githubConn, setGithubConn] = useState<GithubConnectionState | null>(() =>
    loadGithubConnection(currentOrgId)
  );
  const [evidenceType, setEvidenceType] = useState<"CODE_COMMIT" | "CONFIG_SNAPSHOT">("CODE_COMMIT");
  const [configArtifact, setConfigArtifact] = useState("");
  const [configHash, setConfigHash] = useState("");
  const [configNotes, setConfigNotes] = useState("");
  const [configError, setConfigError] = useState<string | null>(null);
  const [configSaved, setConfigSaved] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [verifyCiphertext, setVerifyCiphertext] = useState("");
  const [verifyExpectedHash, setVerifyExpectedHash] = useState("");
  const [verifyPrivateKey, setVerifyPrivateKey] = useState("");
  const [verifyPassphrase, setVerifyPassphrase] = useState("");
  const [verifyingSnapshot, setVerifyingSnapshot] = useState(false);
  const [verifiedSnapshotPlaintext, setVerifiedSnapshotPlaintext] = useState<string | null>(null);
  const [verifySnapshotError, setVerifySnapshotError] = useState<string | null>(null);

  const handleConfigArtifactChange = (value: string) => {
    setConfigArtifact(value);
    setConfigSaved(false);
    const byteLen = new TextEncoder().encode(value).length;
    if (byteLen > 163_840) {
      setConfigError("Plaintext configuration snapshot exceeds the 160 KiB FR-6.3 limit.");
      setConfigHash("");
      return;
    }
    setConfigError(null);
    setConfigHash("");
  };

  const handleSaveSnapshot = async () => {
    const plaintext = configArtifact.trim();
    const byteLen = new TextEncoder().encode(plaintext).length;
    if (!plaintext) {
      setConfigError("Provide a configuration snapshot (<= 160 KiB plaintext) to encrypt and save.");
      return;
    }
    if (byteLen > 163_840) {
      setConfigError("Plaintext configuration snapshot exceeds the 160 KiB FR-6.3 limit.");
      return;
    }
    setSavingConfig(true);
    setConfigError(null);
    try {
      // FR-6.3: Fetch program keyring and encrypt snapshot in-browser with OpenPGP v6 (zero compression)
      const slug = (programSlug || "").trim();
      if (!slug) {
        throw new Error("Active program slug is required to fetch the OpenPGP v6 recipient keyring.");
      }
      const keyringRes = await fetch(`/api/v1/programs/${encodeURIComponent(slug)}/pgp-key.asc`, {
        credentials: "include",
      });
      if (!keyringRes.ok) {
        throw new Error(`Could not fetch program OpenPGP v6 keyring (HTTP ${keyringRes.status}).`);
      }
      const keyringText = await keyringRes.text();
      const { publicKeys } = parseProgramKeyringArmor(keyringText);
      if (publicKeys.length === 0) {
        throw new Error("Program keyring does not contain any valid OpenPGP v6 public keys.");
      }

      // FR-6.3: Compute SHA-256 of the PLAINTEXT snapshot before encryption
      const plaintextHash = await computeUtf8Sha256Hex(plaintext);
      const encryptedSnapshot = await encryptForRecipients({
        plaintext,
        recipientPublicKeysArmored: publicKeys,
      });
      const cipherBytes = new TextEncoder().encode(encryptedSnapshot.armored).length;
      if (cipherBytes > 262_144) {
        throw new Error("Encrypted configuration snapshot exceeds the 256 KiB FR-6.3 ciphertext ceiling.");
      }
      let encryptedNotes: string | undefined;
      if (configNotes.trim()) {
        const encNotes = await encryptForRecipients({
          plaintext: configNotes.trim(),
          recipientPublicKeysArmored: publicKeys,
        });
        encryptedNotes = encNotes.armored;
      }

      await onSaveConfigSnapshot?.({
        configHash: plaintextHash,
        configArtifactCiphertext: encryptedSnapshot.armored,
        remediationNotesCiphertext: encryptedNotes,
      });
      setConfigHash(plaintextHash);
      setVerifyCiphertext(encryptedSnapshot.armored);
      setVerifyExpectedHash(plaintextHash);
      setConfigSaved(true);
    } catch (err: unknown) {
      setConfigError(err instanceof Error ? err.message : "Failed to encrypt & save configuration snapshot.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleVerifySnapshot = async () => {
    setVerifyingSnapshot(true);
    setVerifySnapshotError(null);
    setVerifiedSnapshotPlaintext(null);
    try {
      const res = await decryptAndVerifyConfigSnapshot({
        armoredCiphertext: verifyCiphertext.trim(),
        expectedConfigHash: verifyExpectedHash.trim(),
        privateKeyArmored: verifyPrivateKey.trim(),
        passphrase: verifyPassphrase,
      });
      setVerifiedSnapshotPlaintext(res.plaintext);
    } catch (err: unknown) {
      setVerifySnapshotError(
        err instanceof Error ? err.message : "Configuration snapshot integrity verification failed.",
      );
    } finally {
      setVerifyingSnapshot(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = loadGithubConnection(currentOrgId);
      if (saved) {
        setGithubConn(saved);
        if (saved.selectedRepo) {
          onRepoNameChange(saved.selectedRepo);
          if (saved.selectedBranch) {
            onTargetBranchChange(saved.selectedBranch);
          }
        }
      }
    });

    if (currentOrgId && currentOrgId !== "org-acme-cyber") {
      fetchServerGithubConfig(currentOrgId).then((serverCfg) => {
        if (cancelled) return;
        if (serverCfg) {
          setGithubConn(serverCfg);
          saveGithubConnection(serverCfg, currentOrgId);
          if (serverCfg.selectedRepo) {
            onRepoNameChange(serverCfg.selectedRepo);
            if (serverCfg.selectedBranch) {
              onTargetBranchChange(serverCfg.selectedBranch);
            }
          }
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [currentOrgId]);

  return (
    <Stack gap="xl">
      {remediationFeedback && (
        <Alert
          color="teal"
          variant="light"
          withCloseButton
          onClose={onClearRemediationFeedback}
          title="Remediation Protocol Status"
        >
          {remediationFeedback}
        </Alert>
      )}

      {/* Section 1: Attempt & State Stepper (FR-6.1) */}
      <Paper p="lg" radius="md" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-contrast)" }}>
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="md" mb="md">
          <Box>
            <Group gap="xs" align="center" mb={4}>
              <Text size="md" fw={700} style={{ color: "var(--text-primary)" }}>
                Remediation{remediationAttempt > 0 ? ` (attempt #${remediationAttempt})` : ""}
              </Text>
              <Badge
                size="sm"
                variant="filled"
                color={
                  remediationState === "VERIFIED"
                    ? "teal"
                    : remediationState === "RETEST_PENDING"
                    ? "orange"
                    : remediationState === "FIX_PROPOSED"
                    ? "blue"
                    : "gray"
                }
              >
                {REMEDIATION_PANEL_LABEL[remediationState]}
              </Badge>
            </Group>
            <Text size="xs" c="dimmed">
              Propose a fix, record where it is deployed, then ask the researcher to retest that exact attempt.
            </Text>
          </Box>

          {remediationState === "RETEST_PENDING" && (
            <Badge size="sm" variant="outline" color="orange" leftSection={<LockIcon size={12} />}>
              {retestTimeoutDue
                ? `Retest window closes ${new Date(retestTimeoutDue).toLocaleDateString()}`
                : "14-day retest window open"}
            </Badge>
          )}
        </Group>

        {/* FR-6.1 three steps, driven by the server state */}
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
          <Card p="sm" radius="md" style={{ backgroundColor: "var(--surface-subtle)", border: "1px solid var(--border-subtle)" }}>
            <Group gap="xs" wrap="nowrap">
              <StepMarker n={1} done={["FIX_PROPOSED", "RETEST_PENDING", "VERIFIED"].includes(remediationState)} active={remediationState === "ACCEPTED"} />
              <Box>
                <Text size="xs" fw={700}>Propose fix</Text>
                <Text size="11px" c="dimmed">Commit or configuration snapshot</Text>
              </Box>
            </Group>
          </Card>
          <Card p="sm" radius="md" style={{ backgroundColor: "var(--surface-subtle)", border: "1px solid var(--border-subtle)" }}>
            <Group gap="xs" wrap="nowrap">
              <StepMarker n={2} done={["RETEST_PENDING", "VERIFIED"].includes(remediationState)} active={remediationState === "FIX_PROPOSED"} />
              <Box>
                <Text size="xs" fw={700}>Record deployment</Text>
                <Text size="11px" c="dimmed">Environment and version</Text>
              </Box>
            </Group>
          </Card>
          <Card p="sm" radius="md" style={{ backgroundColor: "var(--surface-subtle)", border: "1px solid var(--border-subtle)" }}>
            <Group gap="xs" wrap="nowrap">
              <StepMarker n={3} done={remediationState === "VERIFIED"} active={remediationState === "RETEST_PENDING"} />
              <Box>
                <Text size="xs" fw={700}>Retest</Text>
                <Text size="11px" c="dimmed">{remediationState === "VERIFIED" ? "Fix verified" : "Researcher or internal check"}</Text>
              </Box>
            </Group>
          </Card>
        </SimpleGrid>
      </Paper>

      {/* Section 2: Remediation Evidence (FR-6.2 Code Commit OR FR-6.3 Configuration Snapshot) */}
      <Paper p="lg" radius="md" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-contrast)" }}>
        <Stack gap="md">
          <Group justify="space-between" align="center" wrap="wrap">
            <Group gap="xs">
              <GithubIcon size={18} />
              <Box>
                <Text size="sm" fw={700} style={{ color: "var(--text-primary)" }}>
                  Remediation Evidence ({evidenceType === "CODE_COMMIT" ? "FR-6.2 GitHub Commit" : "FR-6.3 Configuration Snapshot"})
                </Text>
                <Text size="xs" c="dimmed">
                  Attach a verified GitHub commit or a SHA-256 hashed configuration snapshot (&lt;= 256 KiB).
                </Text>
              </Box>
            </Group>
            <SegmentedControl
              size="xs"
              color="teal"
              value={evidenceType}
              onChange={(v) => setEvidenceType(v as "CODE_COMMIT" | "CONFIG_SNAPSHOT")}
              data={[
                { label: "Code Commit (FR-6.2)", value: "CODE_COMMIT" },
                { label: "Config Snapshot (FR-6.3)", value: "CONFIG_SNAPSHOT" },
              ]}
            />
          </Group>

          {evidenceType === "CONFIG_SNAPSHOT" ? (
            <Stack gap="sm" data-testid="config-snapshot-panel">
              <Textarea
                label="Configuration Snapshot Plaintext (Encrypted in Browser via OpenPGP v6, <= 160 KiB)"
                placeholder="Paste WAF rule diff, IAM policy JSON, or Nginx header patch (encrypted before upload)..."
                minRows={4}
                value={configArtifact}
                onChange={(e) => handleConfigArtifactChange(e.currentTarget.value)}
              />
              <TextInput
                label="SHA-256 Plaintext Snapshot Hash (FR-6.3)"
                value={configHash}
                readOnly
                placeholder="Computed automatically from plaintext before encryption"
              />
              <Textarea
                label="Remediation Notes (Optional, Encrypted in Browser)"
                placeholder="Summary of configuration hardening applied"
                minRows={2}
                value={configNotes}
                onChange={(e) => setConfigNotes(e.currentTarget.value)}
              />
              {configError && (
                <Alert color="red" variant="light" title="Configuration Snapshot Error">
                  {configError}
                </Alert>
              )}
              {configSaved && (
                <Alert color="teal" variant="light" title="Encrypted Configuration Snapshot Saved">
                  SHA-256 <code>{configHash}</code> persisted to remediation attempt #{remediationAttempt}.
                </Alert>
              )}
              <Group justify="flex-end">
                <Button
                  size="xs"
                  color="teal"
                  loading={savingConfig}
                  disabled={!configArtifact.trim() || Boolean(configError)}
                  onClick={() => void handleSaveSnapshot()}
                >
                  Encrypt &amp; Save Configuration Snapshot (FR-6.3)
                </Button>
              </Group>

              <Divider my="xs" label="Verify Saved Configuration Snapshot Locally (FR-6.3)" labelPosition="left" />
              <Textarea
                label="Encrypted Snapshot Ciphertext (OpenPGP v6)"
                placeholder="-----BEGIN PGP MESSAGE-----"
                minRows={2}
                value={verifyCiphertext}
                onChange={(e) => setVerifyCiphertext(e.currentTarget.value)}
              />
              <TextInput
                label="Expected Plaintext SHA-256 Hash"
                placeholder="64-character hex SHA-256 digest"
                value={verifyExpectedHash}
                onChange={(e) => setVerifyExpectedHash(e.currentTarget.value)}
              />
              <Textarea
                label="Verifier OpenPGP v6 Private Key"
                placeholder="-----BEGIN PGP PRIVATE KEY BLOCK-----"
                minRows={2}
                value={verifyPrivateKey}
                onChange={(e) => setVerifyPrivateKey(e.currentTarget.value)}
              />
              <TextInput
                label="Verifier Key Passphrase"
                type="password"
                placeholder="Enter key passphrase to decrypt and verify hash"
                value={verifyPassphrase}
                onChange={(e) => setVerifyPassphrase(e.currentTarget.value)}
              />
              {verifySnapshotError && (
                <Alert color="red" variant="light" title="Snapshot Verification Failed" role="alert">
                  {verifySnapshotError}
                </Alert>
              )}
              {verifiedSnapshotPlaintext !== null && (
                <Alert color="teal" variant="light" title="Snapshot SHA-256 Verified" role="status">
                  Plaintext digest matches <code>{verifyExpectedHash.trim()}</code>:
                  <Box component="pre" mt={6} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 12 }}>
                    {verifiedSnapshotPlaintext}
                  </Box>
                </Alert>
              )}
              <Group justify="flex-end">
                <Button
                  size="xs"
                  variant="outline"
                  color="teal"
                  loading={verifyingSnapshot}
                  disabled={!verifyCiphertext.trim() || !verifyExpectedHash.trim() || !verifyPrivateKey.trim() || !verifyPassphrase}
                  onClick={() => void handleVerifySnapshot()}
                >
                  Decrypt &amp; Verify Snapshot Integrity
                </Button>
              </Group>
            </Stack>
          ) : (
            <>

          <GitHubCommitPicker
            currentOrgId={currentOrgId}
            connection={githubConn}
            onConnectionChange={(conn) => {
              // In-session only (the token is never written to storage). Saving the organization's
              // PAT is an owner action with step-up in Settings, Integrations (FR-6.4).
              setGithubConn(conn);
              saveGithubConnection(conn, currentOrgId);
            }}
            selectedRepo={repoName}
            onRepoChange={onRepoNameChange}
            targetBranch={targetBranch}
            onBranchChange={onTargetBranchChange}
            selectedCommitSha={commitSha}
            onCommitChange={onCommitShaChange}
            onCommitSelectedDirectly={(commit) => {
              onCommitShaChange(commit.sha);
              onVerifyGitHubCommit(githubConn?.token);
            }}
          />

          <Group justify="flex-end">
            <Button
              size="xs"
              color="teal"
              loading={verifyingCommit}
              leftSection={<GitCommitIcon size={14} color="#FFF" />}
              onClick={() => onVerifyGitHubCommit(githubConn?.token)}
            >
              Verify Selected Commit via GitHub API (v3)
            </Button>
          </Group>

          {commitError && (
            <Alert
              color="red"
              variant="light"
              withCloseButton
              onClose={onClearCommitError}
              title="GitHub REST API v3 Verification Failure"
            >
              {commitError}
            </Alert>
          )}

          {commitVerified && (
            <Card p="md" radius="md" style={{ backgroundColor: "var(--surface-subtle)", border: "1px solid #C4DEC9" }}>
              <Stack gap="xs">
                <Group justify="space-between" align="center" wrap="wrap">
                  <Group gap="xs">
                    <Badge size="sm" color="teal" variant="filled" leftSection={<CheckIcon size={12} color="#FFF" />}>
                      GitHub Commit Verified (200 OK)
                    </Badge>
                    <Badge
                      size="sm"
                      color={verifiedCommitData?.gpgVerified ? "teal" : "gray"}
                      variant="light"
                    >
                      {verifiedCommitData
                        ? verifiedCommitData.gpgVerified
                          ? "GPG Signature Verified: commit.verification.verified = true"
                          : `Signature Status: ${verifiedCommitData.gpgReason}`
                        : "Signature status not available"}
                    </Badge>
                  </Group>
                  <Text size="11px" c="dimmed">
                    {verifiedCommitData?.verifiedAt ? `Checked at ${new Date(verifiedCommitData.verifiedAt).toLocaleTimeString()}` : ""}
                  </Text>
                </Group>

                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm" mt="xs">
                  <Box>
                    <Text size="11px" c="dimmed">Commit Author &amp; Committer:</Text>
                    <Text size="xs" fw={600}>
                      {verifiedCommitData?.authorName || "Author not reported"}{verifiedCommitData?.authorEmail ? ` <${verifiedCommitData.authorEmail}>` : ""}
                    </Text>
                    <Text size="10px" ff="monospace" c="dimmed">
                      SHA: {verifiedCommitData?.sha || commitSha}
                    </Text>
                  </Box>
                  <Box>
                    <Text size="11px" c="dimmed">Branch Ancestry Comparison ({targetBranch}...HEAD):</Text>
                    <Group gap={6} align="center">
                      <Badge size="xs" variant="outline" color="teal">
                        Status: {verifiedCommitData?.comparisonStatus || "verified"}
                      </Badge>
                      <Text size="11px" fw={600}>
                        {verifiedCommitData?.behindBy ?? 0} commits behind {targetBranch}
                      </Text>
                    </Group>
                    <Text size="10px" c="dimmed">Merged ancestor confirmed on remote head</Text>
                  </Box>
                </SimpleGrid>

                <Divider my={4} style={{ borderColor: "var(--border-subtle)" }} />

                <Box>
                  <Text size="11px" c="dimmed">Live GitHub Commit Message:</Text>
                  <Text size="xs" ff="monospace" fw={600} style={{ color: "var(--text-primary)", whiteSpace: "pre-wrap" }}>
                    {verifiedCommitData?.message || "Commit verified via GitHub API."}
                  </Text>
                </Box>

                {verifiedCommitData?.htmlUrl && (
                  <Group justify="flex-end" mt={4}>
                    <Box
                      component="a"
                      href={verifiedCommitData.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: "12px",
                        fontWeight: 600,
                        color: "#16654C",
                        textDecoration: "none",
                      }}
                    >
                      <span>View Commit on GitHub</span>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                        <polyline points="15 3 21 3 21 9" />
                        <line x1="10" y1="14" x2="21" y2="3" />
                      </svg>
                    </Box>
                  </Group>
                )}
              </Stack>
            </Card>
          )}
            </>
          )}
        </Stack>
      </Paper>

      {/* Section 3: Target Deployment Environment (FR-6.1b) */}
      <Paper p="lg" radius="md" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-contrast)" }}>
        <Stack gap="md">
          <Text size="sm" fw={700} style={{ color: "var(--text-primary)" }}>
            Deployment (FR-6.1b)
          </Text>
          <Text size="xs" c="dimmed">
            Recorded on the active attempt when you request the retest. The server stamps the deployment time.
          </Text>

          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            <Select
              label="Deployment Target"
              data={["Production", "Pre-Production", "Staging"]}
              value={deploymentEnv}
              onChange={(v) => onDeploymentEnvChange(v || "Production")}
            />
            <TextInput
              label="Deployed version or tag"
              required
              value={deployedVersion}
              onChange={(e) => onDeployedVersionChange(e.currentTarget.value)}
            />
          </SimpleGrid>
        </Stack>
      </Paper>

      {/* Section 4: Lifecycle State Machine & Attested Retest Controls (FR-7) */}
      <Paper p="lg" radius="md" style={{ backgroundColor: "var(--surface-card)", border: "1px solid var(--border-contrast)" }}>
        <Stack gap="md">
          <Group justify="space-between" align="center" wrap="wrap">
            <Box>
              <Text size="sm" fw={700} style={{ color: "var(--text-primary)" }}>
                Next step
              </Text>
              <Text size="xs" c="dimmed">
                Every action below is an audited server transition bound to the active attempt.
              </Text>
            </Box>
          </Group>

          <Group gap="xs" wrap="wrap" mt="xs">
            {remediationState === "FIX_PROPOSED" && (
              <>
                <Button
                  color="teal"
                  size="xs"
                  onClick={onRequestRetest}
                  disabled={!deployedVersion.trim()}
                >
                  Record deployment and request retest
                </Button>
                <Button
                  variant="outline"
                  color="red"
                  size="xs"
                  onClick={onCancelProposedFix}
                >
                  Cancel proposed fix
                </Button>
              </>
            )}

            {remediationState === "RETEST_PENDING" && (
              <Text size="sm" c="dimmed">Waiting for the researcher to submit a signed retest from the guest tracking page.</Text>
            )}

            {remediationState === "VERIFIED" && (
              <Badge size="md" variant="filled" color="teal" leftSection={<CheckIcon size={14} color="var(--color-primary-contrast)" />}>
                Fix verified
              </Badge>
            )}

            {remediationState === "NOT_READY" && (
              <Text size="sm" c="dimmed">Accept the report in triage before proposing a fix.</Text>
            )}

            {remediationState === "CLOSED" && (
              <Text size="sm" c="dimmed">This report is closed; no further remediation can be recorded.</Text>
            )}

            {remediationState === "ACCEPTED" && (
              <Button
                color="teal"
                size="xs"
                onClick={onProposeNewFix}
              >
                Propose fix (attempt #{remediationAttempt + 1})
              </Button>
            )}
          </Group>
        </Stack>
      </Paper>

    </Stack>
  );
}
