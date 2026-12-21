"use client";

import { Alert, Badge, Box, Button, Divider, Group, Paper, PasswordInput, Stack, Text } from "@mantine/core";
import { CheckIcon, ArrowRightIcon, ArrowLeftIcon, DownloadIcon } from "../onboarding-shared";
import type { OnboardingFlow } from "../use-onboarding-flow";

/** Onboarding step 5 (Recovery key). JSX moved verbatim from app/onboarding/page.tsx. */
export function OnboardingStep5({ flow }: { flow: OnboardingFlow }) {
  const { setActiveStep, setMaxUnlockedStep, recoveryPassphrase, setRecoveryPassphrase, confirmRecoveryPassphrase, setConfirmRecoveryPassphrase, recoveryDownloaded, recoveryFingerprint, testPassphrase, setTestPassphrase, recoveryChallengePassed, recoveryError, handleDownloadRecoveryKey, handleRunRecoveryTest } = flow;
  return (
            <Stack gap="lg">
              <Box>
                <Group justify="space-between" align="center" mb={4}>
                  <Badge variant="light" color="teal" size="sm">
                    Step 05 of 07
                  </Badge>
                  {recoveryChallengePassed && (
                    <Group gap={4}>
                      <CheckIcon size={13} color="var(--heading-accent)" />
                      <Text size="xs" fw={700} style={{ color: "var(--heading-accent)" }}>
                        Recovery Verified
                      </Text>
                    </Group>
                  )}
                </Group>
                <Text
                  style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: "1.25rem",
                    fontWeight: 800,
                    color: "var(--text-primary)",
                    letterSpacing: "-0.01em",
                  }}
                >
                  Offline Master Recovery Key
                </Text>
                <Text size="sm" style={{ color: "var(--text-muted)", marginTop: 2 }}>
                  Mandatory disaster recovery export. This key restores organization access if all defenders lose authentication. You must verify local offline decryption before activating.
                </Text>
              </Box>

              {recoveryError && (
                <Alert color="red" variant="light" title="Recovery Key Error">
                  {recoveryError}
                </Alert>
              )}

              {recoveryChallengePassed ? (
                <Paper
                  p="lg"
                  radius="md"
                  style={{
                    backgroundColor: "var(--surface-subtle)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <Group justify="space-between">
                    <Group gap="sm">
                      <Box
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: "50%",
                          backgroundColor: "var(--heading-accent)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <CheckIcon size={14} color="#FFFFFF" />
                      </Box>
                      <Box>
                        <Text size="sm" fw={700} style={{ color: "var(--text-primary)" }}>
                          Offline recovery key verified successfully
                        </Text>
                        <Text size="xs" style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          {recoveryFingerprint} · Decryption challenge passed offline
                        </Text>
                      </Box>
                    </Group>
                    <Badge variant="light" color="teal">
                      Verified
                    </Badge>
                  </Group>
                </Paper>
              ) : (
                <Stack gap="md">
                  <PasswordInput
                    label="Master recovery key passphrase"
                    required
                    value={recoveryPassphrase}
                    onChange={(e) => setRecoveryPassphrase(e.currentTarget.value)}
                    placeholder="Enter offline master passphrase (min 8 chars)"
                  />

                  <PasswordInput
                    label="Confirm master passphrase"
                    required
                    value={confirmRecoveryPassphrase}
                    onChange={(e) => setConfirmRecoveryPassphrase(e.currentTarget.value)}
                    placeholder="Repeat master passphrase"
                  />

                  <Group justify="flex-start" mt="xs" className="step-actions-group">
                    <Button
                      variant="outline"
                      color="teal"
                      style={{ maxWidth: "100%", height: "auto", minHeight: 40, whiteSpace: "normal", padding: "8px 14px" }}
                      leftSection={<DownloadIcon size={14} />}
                      onClick={handleDownloadRecoveryKey}
                    >
                      <span className="btn-text-full">
                        {recoveryDownloaded ? "Re-download org-recovery-key.asc" : "Download Master Recovery Key (org-recovery-key.asc)"}
                      </span>
                      <span className="btn-text-short">
                        {recoveryDownloaded ? "Re-download recovery key (.asc)" : "Download Recovery Key (.asc)"}
                      </span>
                    </Button>
                  </Group>

                  {recoveryDownloaded && (
                    <Box mt="sm">
                      <Text size="sm" fw={600} style={{ color: "var(--text-primary)", marginBottom: 6 }}>
                        Local Decryption Challenge (FR-3.6)
                      </Text>
                      <PasswordInput
                        label="Enter passphrase to test offline decryption"
                        required
                        value={testPassphrase}
                        onChange={(e) => setTestPassphrase(e.currentTarget.value)}
                        placeholder="Type the recovery passphrase you just set"
                      />
                    </Box>
                  )}
                </Stack>
              )}

              <Divider style={{ borderColor: "var(--border-subtle)" }} />

              <Group justify="space-between" align="center" wrap="wrap" gap="sm" className="step-actions-group">
                <Button
                  variant="subtle"
                  color="gray"
                  leftSection={<ArrowLeftIcon size={14} />}
                  onClick={() => setActiveStep(4)}
                >
                  Back
                </Button>
                {recoveryChallengePassed ? (
                  <Button
                    style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF" }}
                    rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                    onClick={() => {
                      setMaxUnlockedStep((prev) => Math.max(prev, 6));
                      setActiveStep(6);
                    }}
                  >
                    <span className="btn-text-full">Continue to Program Defenders</span>
                    <span className="btn-text-short">Continue to Defenders</span>
                  </Button>
                ) : (
                  <Button
                    disabled={!recoveryDownloaded}
                    style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF", maxWidth: "100%", whiteSpace: "normal" }}
                    rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                    onClick={handleRunRecoveryTest}
                  >
                    <span className="btn-text-full">Decrypt & Verify Key Offline</span>
                    <span className="btn-text-short">Verify Key Offline</span>
                  </Button>
                )}
              </Group>
            </Stack>
  );
}
