"use client";

import { Avatar, Badge, Box, Button, Divider, Group, Paper, Stack, Text } from "@mantine/core";
import { CheckIcon, ArrowRightIcon, ArrowLeftIcon } from "../onboarding-shared";
import type { OnboardingFlow } from "../use-onboarding-flow";

/** Onboarding step 6 (Defenders). JSX moved verbatim from app/onboarding/page.tsx. */
export function OnboardingStep6({ flow }: { flow: OnboardingFlow }) {
  const { setActiveStep, defenders, defendersConfirmed, handleConfirmDefenders } = flow;
  return (
            <Stack gap="lg">
              <Box>
                <Group justify="space-between" align="center" mb={4}>
                  <Badge variant="light" color="teal" size="sm">
                    Step 06 of 07
                  </Badge>
                  {defendersConfirmed && (
                    <Group gap={4}>
                      <CheckIcon size={13} color="var(--heading-accent)" />
                      <Text size="xs" fw={700} style={{ color: "var(--heading-accent)" }}>
                        Defenders Confirmed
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
                  Program Defenders & Recipients
                </Text>
                <Text size="sm" style={{ color: "var(--text-muted)", marginTop: 2 }}>
                  Assign authorized report defenders. Incoming vulnerability disclosures will be encrypted to the public keys of these designated recipients.
                </Text>
              </Box>

              <Stack gap="xs">
                {defenders.map((d) => (
                  <Paper
                    key={d.id}
                    p="sm"
                    radius="md"
                    style={{
                      backgroundColor: "var(--surface-subtle)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <Group justify="space-between">
                      <Group gap="sm">
                        <Avatar color="teal" radius="xl" size="sm">
                          {d.name.slice(0, 2).toUpperCase()}
                        </Avatar>
                        <Box>
                          <Text size="sm" fw={600} style={{ color: "var(--text-primary)" }}>
                            {d.name}
                          </Text>
                          <Text size="xs" style={{ color: "var(--text-muted)" }}>
                            {d.role}
                          </Text>
                        </Box>
                      </Group>
                      <Badge size="xs" variant="light" color="teal">
                        {d.keyStatus}
                      </Badge>
                    </Group>
                  </Paper>
                ))}
              </Stack>

              <Divider style={{ borderColor: "var(--border-subtle)" }} />

              <Group justify="space-between" align="center" wrap="wrap" gap="sm" className="step-actions-group">
                <Button
                  variant="subtle"
                  color="gray"
                  leftSection={<ArrowLeftIcon size={14} />}
                  onClick={() => setActiveStep(5)}
                >
                  Back
                </Button>
                <Button
                  style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF" }}
                  rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                  onClick={handleConfirmDefenders}
                >
                  <span className="btn-text-full">Confirm Defenders & Continue</span>
                  <span className="btn-text-short">Confirm & Continue</span>
                </Button>
              </Group>
            </Stack>
  );
}
