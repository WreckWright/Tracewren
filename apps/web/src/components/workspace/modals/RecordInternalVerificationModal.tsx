"use client";

import React, { useState } from "react";
import {
  Alert,
  Badge,
  Box,
  Button,
  Checkbox,
  Divider,
  Group,
  Modal,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { CheckIcon, ShieldIcon } from "../icons";

export interface RecordInternalVerificationModalProps {
  opened: boolean;
  onClose: () => void;
  reportTitle?: string;
  reportId?: string;
  /** Resolves when the server has recorded the transition; rejects with a message to show. */
  onConfirm?: (attestation: InternalVerificationAttestation) => Promise<void>;
}

export interface InternalVerificationAttestation {
  outcome: "PASS" | "FAIL";
  environment: string;
  notes: string;
  testerName: string;
  evidenceLog: string;
  verifierAuthoredFix: boolean;
}

export function RecordInternalVerificationModal({
  opened,
  onClose,
  reportTitle = "Cross-Tenant Workspace Boundary Bypass",
  reportId = "REP-01",
  onConfirm,
}: RecordInternalVerificationModalProps) {
  const [outcome, setOutcome] = useState<"PASS" | "FAIL">("PASS");
  const [environment, setEnvironment] = useState<string>("");
  const [testerName, setTesterName] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [evidenceLog, setEvidenceLog] = useState<string>("");
  const [verifierAuthoredFix, setVerifierAuthoredFix] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onConfirm) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm({ outcome, environment: environment.trim(), notes: notes.trim(), testerName: testerName.trim(), evidenceLog, verifierAuthoredFix });
      setNotes("");
      setEvidenceLog("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The verification was not recorded.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <ShieldIcon size={18} color="var(--mantine-color-teal-6)" />
          <Text fw={700} style={{ color: "var(--text-primary)" }}>
            Record Internal Remediation Verification
          </Text>
        </Group>
      }
      size="lg"
      centered
      styles={{
        content: {
          backgroundColor: "var(--surface-card)",
          border: "1px solid var(--border-contrast)",
        },
      }}
    >
      <form onSubmit={handleSubmit}>
        <Stack gap="md">
          <Box>
            <Group justify="space-between" align="center" mb={4}>
              <Text size="xs" c="dimmed">
                Target Report: <strong style={{ color: "var(--text-primary)" }}>{reportTitle}</strong> ({reportId})
              </Text>
              <Badge size="xs" variant="outline" color="teal">
                IEEE/ISO 29147 &amp; FR-6.3
              </Badge>
            </Group>
            <Text size="xs" c="dimmed">
              Attest to the internal verification of the proposed security remediation before or in parallel with external researcher re-validation.
            </Text>
          </Box>

          <Divider style={{ borderColor: "var(--border-subtle)" }} />

          <Group grow align="flex-start">
            <Select
              label="Verification Outcome"
              value={outcome}
              onChange={(val) => setOutcome(val === "FAIL" ? "FAIL" : "PASS")}
              data={[
                { value: "PASS", label: "Pass: fix verified" },
                { value: "FAIL", label: "Fail: still reproducible" },
              ]}
              description="Pass closes the report as verified internally. Fail returns it to Accepted."
              required
            />
            <TextInput
              label="Verification environment"
              value={environment}
              onChange={(e) => setEnvironment(e.currentTarget.value)}
              placeholder="e.g. staging, release 2.4.1"
              description="Where the fix was tested."
              required
            />
          </Group>

          <TextInput
            label="Attesting Security Engineer"
            value={testerName}
            onChange={(e) => setTesterName(e.currentTarget.value)}
            description="Active defender recording the cryptographic audit trail entry."
            required
          />

          <Textarea
            label="Verification Notes & Steps"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.currentTarget.value)}
            placeholder="Describe how you reproduced the original issue and what changed."
            description="Encrypted in your browser for the researcher and the program's defenders."
            required
          />

          <Checkbox
            checked={verifierAuthoredFix}
            onChange={(e) => setVerifierAuthoredFix(e.currentTarget.checked)}
            label="I wrote or reviewed this fix myself (conflict-of-interest disclosure)"
          />

          <Box>
            <Text size="xs" fw={600} mb={4} style={{ color: "var(--text-secondary)" }}>
              Test Evidence / HTTP Response Log
            </Text>
            <Textarea
              rows={3}
              value={evidenceLog}
              onChange={(e) => setEvidenceLog(e.currentTarget.value)}
              styles={{
                input: {
                  fontFamily: "var(--font-mono)",
                  fontSize: "11px",
                  backgroundColor: "var(--surface-subtle)",
                },
              }}
              description="Raw test evidence proving exploit mitigation (e.g. HTTP 403 Forbidden on illegal cross-tenant attempts)."
            />
          </Box>

          <Alert
            color="teal"
            variant="light"
            icon={<ShieldIcon size={14} />}
            title="What gets recorded"
          >
            <Text size="xs">
              The server checks this against the deployed fix attempt and writes the state change, the encrypted notes and a signed audit entry together.
            </Text>
          </Alert>

          {error && (
            <Alert color="red" variant="light" title="Not recorded">
              <Text size="xs">{error}</Text>
            </Alert>
          )}

          <Group justify="flex-end" gap="sm" mt="xs">
            <Button variant="default" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              color="teal"
              size="sm"
              loading={submitting}
              leftSection={<CheckIcon size={14} color="#FFF" />}
            >
              Confirm &amp; Record Attestation
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
