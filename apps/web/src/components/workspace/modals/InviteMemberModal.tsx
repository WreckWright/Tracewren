"use client";

import React, { useState } from "react";
import { Alert, Box, Button, Code, CopyButton, Group, Modal, Select, Stack, Text, TextInput } from "@mantine/core";
import type { ProgramItem } from "../types";
import { CheckIcon, CopyIcon, ShieldIcon } from "../icons";
import { sendMemberInviteApi, type MemberInviteResponse } from "../workspace-actions";
import { StepUpCodeInput } from "../StepUpCodeInput";

export interface InviteMemberModalProps {
  opened: boolean;
  onClose: () => void;
  organizationId: string;
  programsList: ProgramItem[];
  /** Called after the server accepted the invitation, so the caller can reload the member list. */
  onInvited: (result: MemberInviteResponse, email: string) => void;
}

const ROLES = [
  { label: "Lead triager: triages and coordinates", value: "LEAD_TRIAGER" },
  { label: "Triager: reproduces and verifies reports", value: "TRIAGER" },
  { label: "Code reviewer: checks fix commits", value: "REVIEWER" },
  { label: "Remediation engineer: writes fixes", value: "REMEDIATOR" },
];

/** FR-1.3c (3): adding a program member is an owner action that needs a fresh authenticator code. */
export function InviteMemberModal({ opened, onClose, organizationId, programsList, onInvited }: InviteMemberModalProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("TRIAGER");
  const [programSlug, setProgramSlug] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ response: MemberInviteResponse; email: string } | null>(null);

  const selectedSlug = programSlug ?? programsList[0]?.slug ?? null;
  const program = programsList.find((p) => p.slug === selectedSlug);

  const reset = () => {
    setEmail(""); setRole("TRIAGER"); setCode(""); setError(null); setResult(null);
  };
  const close = () => {
    if (sending) return;
    reset();
    onClose();
  };

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    if (!program) {
      setError("Create a program first: members are invited to a specific program.");
      return;
    }
    setSending(true);
    const target = email.trim();
    try {
      const response = await sendMemberInviteApi({
        email: target,
        role,
        programName: program.name,
        programSlug: program.slug,
        organizationId,
        totpCode: code,
      });
      setResult({ response, email: target });
      setCode("");
      onInvited(response, target);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The invitation was not sent.");
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={
        <Group gap="xs">
          <ShieldIcon size={18} color="var(--color-primary)" />
          <Text fw={700}>{result ? "Invitation sent" : "Invite a program member"}</Text>
        </Group>
      }
      centered
      styles={{ content: { backgroundColor: "var(--surface-card)" } }}
    >
      {result ? (
        <Stack gap="md">
          <Alert color="teal" variant="light" title={result.response.directAccepted ? "Member added" : "Invitation recorded"}>
            {result.response.message ||
              (result.response.directAccepted
                ? `${result.email} already had an account and was added to the program.`
                : `An invitation for ${result.email} was queued for delivery.`)}
          </Alert>
          {result.response.onboardingUrl && (
            <Box p="sm" style={{ backgroundColor: "var(--surface-subtle)", borderRadius: "var(--radius-md)", border: "1px solid var(--border-subtle)" }}>
              <Text size="xs" fw={700} c="dimmed" mb="var(--space-1)">Invitation link</Text>
              <Code block style={{ wordBreak: "break-all", fontSize: "var(--type-micro)", marginBottom: "var(--space-2)" }}>{result.response.onboardingUrl}</Code>
              <Group justify="space-between" align="center" wrap="wrap">
                <Text size="xs" c="dimmed">Share it with the invitee if the email does not arrive.</Text>
                <CopyButton value={result.response.onboardingUrl}>
                  {({ copied, copy }) => (
                    <Button size="xs" variant="light" color={copied ? "teal" : "gray"} onClick={copy}
                      leftSection={copied ? <CheckIcon size={12} /> : <CopyIcon size={12} />}>
                      {copied ? "Copied" : "Copy link"}
                    </Button>
                  )}
                </CopyButton>
              </Group>
            </Box>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={reset}>Invite another</Button>
            <Button color="teal" onClick={close}>Done</Button>
          </Group>
        </Stack>
      ) : (
        <form onSubmit={submit}>
          <Stack gap="md">
            <TextInput label="Work email" placeholder="defender@example.com" required type="email" value={email}
              disabled={sending} onChange={(e) => setEmail(e.currentTarget.value)}
              description="Someone who already has an account here is added straight away." />
            <Select label="Role" data={ROLES} value={role} disabled={sending} onChange={(v) => setRole(v || "TRIAGER")} />
            <Select
              label="Program"
              data={programsList.map((p) => ({ label: p.name, value: p.slug }))}
              value={selectedSlug}
              disabled={sending || programsList.length === 0}
              placeholder={programsList.length === 0 ? "No programs yet" : undefined}
              onChange={(v) => setProgramSlug(v)}
            />
            <StepUpCodeInput value={code} onChange={setCode} disabled={sending}
              description="Adding a member is an owner action and needs a fresh authenticator code." />
            {error && <Alert color="red" variant="light">{error}</Alert>}
            <Group justify="flex-end" mt="sm">
              <Button variant="subtle" color="gray" onClick={close} disabled={sending}>Cancel</Button>
              <Button type="submit" color="teal" loading={sending} disabled={programsList.length === 0}>Send invitation</Button>
            </Group>
          </Stack>
        </form>
      )}
    </Modal>
  );
}
