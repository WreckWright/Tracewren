"use client";

import { Alert, Badge, Box, Button, Divider, Group, Stack, Text, TextInput } from "@mantine/core";
import { CheckIcon, ArrowRightIcon } from "../onboarding-shared";
import type { OnboardingFlow } from "../use-onboarding-flow";

/** Onboarding step 1 (Workspace). JSX moved verbatim from app/onboarding/page.tsx. */
export function OnboardingStep1({ flow }: { flow: OnboardingFlow }) {
  const { orgName, setOrgName, orgSlug, setOrgSlug, programName, setProgramName, securityContactUrl, setSecurityContactUrl, step1Completed, step1Error, handleSaveStep1 } = flow;
  return (
            <Stack gap="lg">
              <Box>
                <Group justify="space-between" align="center" mb={4}>
                  <Badge variant="light" color="teal" size="sm">
                    Step 01 of 07
                  </Badge>
                  {step1Completed && (
                    <Group gap={4}>
                      <CheckIcon size={13} color="var(--heading-accent)" />
                      <Text size="xs" fw={700} style={{ color: "var(--heading-accent)" }}>
                        Completed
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
                  Workspace Identity
                </Text>
                <Text size="sm" style={{ color: "var(--text-muted)", marginTop: 2 }}>
                  Set up your organization legal name, program slug, and official security contact endpoint.
                </Text>
              </Box>

              {step1Error && (
                <Alert color="red" variant="light" title="Validation Error">
                  {step1Error}
                </Alert>
              )}

              <Stack gap="md">
                <TextInput
                  label="Organization name"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.currentTarget.value)}
                  placeholder="e.g. Northstar Security"
                />

                <TextInput
                  label="Public slug"
                  required
                  value={orgSlug}
                  onChange={(e) => setOrgSlug(e.currentTarget.value)}
                  description="Used in public disclosure URLs: /programs/[slug]"
                  placeholder="e.g. northstar"
                />

                <TextInput
                  label="Program name"
                  required
                  value={programName}
                  onChange={(e) => setProgramName(e.currentTarget.value)}
                  placeholder="e.g. Core vulnerability disclosure"
                />

                <TextInput
                  label="Security contact URL"
                  required
                  value={securityContactUrl}
                  onChange={(e) => setSecurityContactUrl(e.currentTarget.value)}
                  placeholder="e.g. https://domain.example/security"
                />
              </Stack>

              <Divider style={{ borderColor: "var(--border-subtle)" }} />

              <Group justify="flex-end" className="step-actions-group">
                <Button
                  style={{ backgroundColor: "var(--color-primary)", color: "#FFFFFF" }}
                  rightSection={<ArrowRightIcon size={14} color="#FFFFFF" />}
                  onClick={handleSaveStep1}
                >
                  <span className="btn-text-full">Save & Continue to Authenticator</span>
                  <span className="btn-text-short">Continue to Authenticator</span>
                </Button>
              </Group>
            </Stack>
  );
}
