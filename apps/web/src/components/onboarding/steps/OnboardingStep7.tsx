"use client";

import { Alert, Badge, Box, Button, Divider, Group, Loader, Paper, Stack, Text } from "@mantine/core";
import { CheckIcon, ArrowLeftIcon, ShieldCheckIcon } from "../onboarding-shared";
import type { OnboardingFlow } from "../use-onboarding-flow";

/** Onboarding step 7 (Activate). JSX moved verbatim from app/onboarding/page.tsx. */
export function OnboardingStep7({ flow }: { flow: OnboardingFlow }) {
  const { setActiveStep, orgName, orgSlug, domainInput, activating, activationError, activatedSuccess, handleSignAndActivate } = flow;
  return (
            <Stack gap="lg">
              <Box>
                <Badge variant="light" color="teal" size="sm" mb={4}>
                  Step 07 of 07
                </Badge>
                <Text
                  style={{
                    fontFamily: "var(--font-heading)",
                    fontSize: "1.25rem",
                    fontWeight: 800,
                    color: "var(--text-primary)",
                    letterSpacing: "-0.01em",
                  }}
                >
                  Sign Policy & Activate Disclosure Vault
                </Text>
                <Text size="sm" style={{ color: "var(--text-muted)", marginTop: 2 }}>
                  Final cryptographic commitment. Once signed, your public RFC 9116 security.txt manifest will activate and the intake vault will open for encrypted disclosures.
                </Text>
              </Box>

              {activationError && (
                <Alert color="red" variant="light" title="Activation Error">
                  {activationError}
                </Alert>
              )}

              {activatedSuccess ? (
                <Paper
                  p="xl"
                  radius="md"
                  style={{
                    backgroundColor: "rgba(11, 46, 34, 0.05)",
                    border: "1px solid var(--heading-accent)",
                    textAlign: "center",
                  }}
                >
                  <Stack align="center" gap="sm">
                    <Box
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: "50%",
                        backgroundColor: "var(--heading-accent)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <CheckIcon size={24} color="#FFFFFF" />
                    </Box>
                    <Text
                      style={{
                        fontFamily: "var(--font-heading)",
                        fontSize: "1.2rem",
                        fontWeight: 800,
                        color: "var(--text-primary)",
                      }}
                    >
                      Organization Vault Activated
                    </Text>
                    <Text size="sm" style={{ color: "var(--text-secondary)" }}>
                      Security perimeter established. Redirecting to workspace dashboard...
                    </Text>
                    <Loader size="sm" color="var(--color-primary)" mt="xs" />
                  </Stack>
                </Paper>
              ) : (
                <Stack gap="md">
                  {/* Readiness Summary Checklist */}
                  <Paper
                    p="md"
                    radius="md"
                    style={{
                      backgroundColor: "var(--surface-subtle)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Stack gap="xs">
                      <Group gap="xs">
                        <CheckIcon size={14} color="var(--heading-accent)" />
                        <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                          Workspace identity registered: <strong>{orgName}</strong> ({orgSlug})
                        </Text>
                      </Group>
                      <Group gap="xs">
                        <CheckIcon size={14} color="var(--heading-accent)" />
                        <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                          Owner RFC 6238 two-factor authenticator linked
                        </Text>
                      </Group>
                      <Group gap="xs">
                        <CheckIcon size={14} color="var(--heading-accent)" />
                        <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                          Domain ownership verified for <strong>{domainInput}</strong>
                        </Text>
                      </Group>
                      <Group gap="xs">
                        <CheckIcon size={14} color="var(--heading-accent)" />
                        <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                          Personal Curve25519 key pair generated and exported locally
                        </Text>
                      </Group>
                      <Group gap="xs">
                        <CheckIcon size={14} color="var(--heading-accent)" />
                        <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                          Master recovery key exported & offline decryption test passed
                        </Text>
                      </Group>
                      <Group gap="xs">
                        <CheckIcon size={14} color="var(--heading-accent)" />
                        <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                          Program defenders assigned to receive encrypted submissions
                        </Text>
                      </Group>
                    </Stack>
                  </Paper>

                  <Text size="xs" style={{ color: "var(--text-muted)" }}>
                    Privileged actions require a fresh step-up challenge valid for 10 minutes. By signing, you confirm that your organization&apos;s security policy conforms to RFC 9116.
                  </Text>
                </Stack>
              )}

              <Divider style={{ borderColor: "var(--border-subtle)" }} />

              <Group justify="space-between" align="center" wrap="wrap" gap="sm" className="step-actions-group">
                <Button
                  variant="subtle"
                  color="gray"
                  leftSection={<ArrowLeftIcon size={14} />}
                  onClick={() => setActiveStep(6)}
                  disabled={activating || activatedSuccess}
                >
                  Back
                </Button>
                <Button
                  loading={activating}
                  disabled={activatedSuccess}
                  style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF", maxWidth: "100%", whiteSpace: "normal" }}
                  rightSection={<ShieldCheckIcon size={15} color="#FFFFFF" />}
                  onClick={handleSignAndActivate}
                >
                  <span className="btn-text-full">Sign Locally & Activate Organization Vault</span>
                  <span className="btn-text-short">Sign & Activate Vault</span>
                </Button>
              </Group>
            </Stack>
  );
}
