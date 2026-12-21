"use client";

import { Alert, Badge, Box, Button, Divider, Group, Paper, Stack, Text, TextInput } from "@mantine/core";
import { CheckIcon, ArrowRightIcon, ArrowLeftIcon, CopyIcon } from "../onboarding-shared";
import type { OnboardingFlow } from "../use-onboarding-flow";

/** Onboarding step 3 (Domain proof). JSX moved verbatim from app/onboarding/page.tsx. */
export function OnboardingStep3({ flow }: { flow: OnboardingFlow }) {
  const { setActiveStep, setMaxUnlockedStep, domainInput, setDomainInput, domainVerified, domainVerifying, domainCheckedTime, domainError, copiedTxtHost, setCopiedTxtHost, copiedTxtValue, setCopiedTxtValue, handleVerifyDomain, dnsTxtRecordName, dnsTxtRecordValue } = flow;
  return (
            <Stack gap="lg">
              <Box>
                <Group justify="space-between" align="center" mb={4}>
                  <Badge variant="light" color="teal" size="sm">
                    Step 03 of 07
                  </Badge>
                  {domainVerified && (
                    <Group gap={4}>
                      <CheckIcon size={13} color="var(--heading-accent)" />
                      <Text size="xs" fw={700} style={{ color: "var(--heading-accent)" }}>
                        Domain Verified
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
                  Domain Ownership Proof
                </Text>
                <Text size="sm" style={{ color: "var(--text-muted)", marginTop: 2 }}>
                  Publish a DNS TXT record challenge to prove ownership of the public vulnerability disclosure perimeter.
                </Text>
              </Box>

              {domainError && (
                <Alert color="red" variant="light" title="Domain Verification Error">
                  {domainError}
                </Alert>
              )}

              {domainVerified ? (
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
                          Domain ownership verified for {domainInput}
                        </Text>
                        <Text size="xs" style={{ color: "var(--text-muted)" }}>
                          DNS TXT verification record matches. Status: {domainCheckedTime || "Pre-verified in registry"}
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
                  <TextInput
                    label="Organization domain"
                    required
                    value={domainInput}
                    onChange={(e) => setDomainInput(e.currentTarget.value)}
                    placeholder="e.g. northstar.example"
                  />

                  <Box>
                    <Text size="sm" fw={600} style={{ color: "var(--text-primary)", marginBottom: 6 }}>
                      Publish DNS TXT challenge
                    </Text>
                    <Paper p="md" radius="md" style={{ backgroundColor: "var(--surface-subtle)", border: "1px solid var(--border-subtle)" }}>
                      <Stack gap="sm">
                        <Group justify="space-between">
                          <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                            <strong>Host / Name:</strong> {dnsTxtRecordName}
                          </Text>
                          <Button
                            size="compact-xs"
                            variant="light"
                            color={copiedTxtHost ? "teal" : "gray"}
                            leftSection={copiedTxtHost ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                            onClick={() => {
                              navigator.clipboard.writeText(dnsTxtRecordName);
                              setCopiedTxtHost(true);
                              setTimeout(() => setCopiedTxtHost(false), 2000);
                            }}
                          >
                            {copiedTxtHost ? "Copied" : "Copy Name"}
                          </Button>
                        </Group>
                        <Divider style={{ borderColor: "var(--border-subtle)" }} />
                        <Group justify="space-between">
                          <Text size="xs" style={{ color: "var(--text-secondary)" }}>
                            <strong>Value / Content:</strong> {dnsTxtRecordValue}
                          </Text>
                          <Button
                            size="compact-xs"
                            variant="light"
                            color={copiedTxtValue ? "teal" : "gray"}
                            leftSection={copiedTxtValue ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                            onClick={() => {
                              navigator.clipboard.writeText(dnsTxtRecordValue);
                              setCopiedTxtValue(true);
                              setTimeout(() => setCopiedTxtValue(false), 2000);
                            }}
                          >
                            {copiedTxtValue ? "Copied" : "Copy Value"}
                          </Button>
                        </Group>
                      </Stack>
                    </Paper>
                  </Box>
                </Stack>
              )}

              <Divider style={{ borderColor: "var(--border-subtle)" }} />

              <Group justify="space-between" align="center" wrap="wrap" gap="sm" className="step-actions-group">
                <Button
                  variant="subtle"
                  color="gray"
                  leftSection={<ArrowLeftIcon size={14} />}
                  onClick={() => setActiveStep(2)}
                >
                  Back
                </Button>
                {domainVerified ? (
                  <Button
                    style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF" }}
                    rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                    onClick={() => {
                      setMaxUnlockedStep((prev) => Math.max(prev, 4));
                      setActiveStep(4);
                    }}
                  >
                    <span className="btn-text-full">Continue to Personal Key</span>
                    <span className="btn-text-short">Continue to Key</span>
                  </Button>
                ) : (
                  <Button
                    loading={domainVerifying}
                    style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF" }}
                    rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                    onClick={handleVerifyDomain}
                  >
                    <span className="btn-text-full">Verify DNS Record & Continue</span>
                    <span className="btn-text-short">Verify DNS & Continue</span>
                  </Button>
                )}
              </Group>
            </Stack>
  );
}
