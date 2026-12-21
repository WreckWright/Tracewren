"use client";

import { Alert, Badge, Box, Button, Divider, Group, Paper, PasswordInput, Stack, Text } from "@mantine/core";
import { CheckIcon, ArrowRightIcon, ArrowLeftIcon, DownloadIcon } from "../onboarding-shared";
import type { OnboardingFlow } from "../use-onboarding-flow";

/** Onboarding step 4 (Personal key). JSX moved verbatim from app/onboarding/page.tsx. */
export function OnboardingStep4({ flow }: { flow: OnboardingFlow }) {
  const { setActiveStep, setMaxUnlockedStep, personalPassphrase, setPersonalPassphrase, confirmPersonalPassphrase, setConfirmPersonalPassphrase, personalKeyGenerated, personalKeyFingerprint, personalKeyError, handleGeneratePersonalKey } = flow;
  return (
            <Stack gap="lg">
              <Box>
                <Group justify="space-between" align="center" mb={4}>
                  <Badge variant="light" color="teal" size="sm">
                    Step 04 of 07
                  </Badge>
                  {personalKeyGenerated && (
                    <Group gap={4}>
                      <CheckIcon size={13} color="var(--heading-accent)" />
                      <Text size="xs" fw={700} style={{ color: "var(--heading-accent)" }}>
                        Key Generated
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
                  Personal Local Encryption Key
                </Text>
                <Text size="sm" style={{ color: "var(--text-muted)", marginTop: 2 }}>
                  Generate your client-side Curve25519 key pair. This personal key is stored locally and used to decrypt vulnerability disclosures sent specifically to you.
                </Text>
              </Box>

              {personalKeyError && (
                <Alert color="red" variant="light" title="Key Passphrase Error">
                  {personalKeyError}
                </Alert>
              )}

              {personalKeyGenerated ? (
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
                          Local Curve25519 key pair generated
                        </Text>
                        <Text size="xs" style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>
                          {personalKeyFingerprint} · exported to .bbt-user-keys.json
                        </Text>
                      </Box>
                    </Group>
                    <Badge variant="light" color="teal">
                      Saved Locally
                    </Badge>
                  </Group>
                </Paper>
              ) : (
                <Stack gap="md">
                  <PasswordInput
                    label="Local encryption passphrase"
                    required
                    value={personalPassphrase}
                    onChange={(e) => setPersonalPassphrase(e.currentTarget.value)}
                    placeholder="Passphrase to protect local key (min 8 chars)"
                  />

                  <PasswordInput
                    label="Confirm passphrase"
                    required
                    value={confirmPersonalPassphrase}
                    onChange={(e) => setConfirmPersonalPassphrase(e.currentTarget.value)}
                    placeholder="Repeat passphrase"
                  />
                </Stack>
              )}

              <Divider style={{ borderColor: "var(--border-subtle)" }} />

              <Group justify="space-between" align="center" wrap="wrap" gap="sm" className="step-actions-group">
                <Button
                  variant="subtle"
                  color="gray"
                  leftSection={<ArrowLeftIcon size={14} />}
                  onClick={() => setActiveStep(3)}
                >
                  Back
                </Button>
                {personalKeyGenerated ? (
                  <Button
                    style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF" }}
                    rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                    onClick={() => {
                      setMaxUnlockedStep((prev) => Math.max(prev, 5));
                      setActiveStep(5);
                    }}
                  >
                    <span className="btn-text-full">Continue to Master Recovery Key</span>
                    <span className="btn-text-short">Continue to Recovery Key</span>
                  </Button>
                ) : (
                  <Button
                    style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF", maxWidth: "100%", whiteSpace: "normal" }}
                    leftSection={<DownloadIcon size={14} />}
                    rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                    onClick={handleGeneratePersonalKey}
                  >
                    <span className="btn-text-full">Generate & Download .bbt-user-keys.json</span>
                    <span className="btn-text-short">Generate Key Pair (.json)</span>
                  </Button>
                )}
              </Group>
            </Stack>
  );
}
