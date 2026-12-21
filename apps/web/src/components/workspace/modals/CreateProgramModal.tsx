"use client";

import React, { useState } from "react";
import { Alert, Button, Group, Modal, Select, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { createProgramApi } from "../workspace-actions";
import { StepUpCodeInput } from "../StepUpCodeInput";
import type { ProgramItem } from "../types";

export interface CreateProgramModalProps {
  opened: boolean;
  onClose: () => void;
  organizationId: string;
  /** Called with the program exactly as the server stored it. */
  onCreated: (program: ProgramItem) => void;
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/;

function lines(text: string): string[] {
  return text.split("\n").map((l) => l.trim()).filter(Boolean);
}

/**
 * FR-2.4 / FR-1.3c (1): creates a disclosure program with structured IN_SCOPE / OUT_OF_SCOPE tables.
 * Activation is a privileged owner action, so the server requires a fresh authenticator code.
 */
export function CreateProgramModal({ opened, onClose, organizationId, onCreated }: CreateProgramModalProps) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [visibility, setVisibility] = useState<"PUBLIC" | "INVITE_ONLY">("PUBLIC");
  const [inScope, setInScope] = useState("");
  const [outOfScope, setOutOfScope] = useState("");
  const [policy, setPolicy] = useState("");
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setName(""); setSlug(""); setVisibility("PUBLIC"); setInScope(""); setOutOfScope(""); setPolicy(""); setCode(""); setError(null);
  };
  const close = () => {
    if (submitting) return;
    reset();
    onClose();
  };

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setError(null);
    if (!SLUG_RE.test(slug)) {
      setError("The address must be 3–60 lowercase letters, digits or hyphens, starting and ending with a letter or digit.");
      return;
    }
    if (lines(inScope).length === 0) {
      setError("List at least one in-scope asset so researchers know what they may test.");
      return;
    }
    setSubmitting(true);
    try {
      const program = await createProgramApi({
        name: name.trim(),
        slug,
        visibility,
        inScope: lines(inScope),
        outOfScope: lines(outOfScope),
        safeHarborPolicy: policy.trim(),
        organizationId,
        totpCode: code,
      });
      onCreated(program);
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The program was not created.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={<Text fw={700}>Create a disclosure program</Text>}
      centered
      size="lg"
      styles={{ content: { backgroundColor: "var(--surface-card)" } }}
    >
      <form onSubmit={submit}>
        <Stack gap="md">
          <TextInput label="Program name" placeholder="Mobile apps and API" required value={name} disabled={submitting}
            onChange={(e) => setName(e.currentTarget.value)} />
          <TextInput
            label="Program address"
            description="Used in the public page URL: /programs/your-address"
            placeholder="mobile-api"
            required
            value={slug}
            disabled={submitting}
            onChange={(e) => setSlug(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
          />
          <Select
            label="Visibility"
            data={[
              { label: "Public: listed with a security.txt manifest", value: "PUBLIC" },
              { label: "Invite only: not listed publicly", value: "INVITE_ONLY" },
            ]}
            value={visibility}
            disabled={submitting}
            onChange={(v) => setVisibility(v === "INVITE_ONLY" ? "INVITE_ONLY" : "PUBLIC")}
          />
          <Textarea label="In scope (one asset per line)" placeholder={"api.example.com\nhttps://app.example.com"} required minRows={3}
            value={inScope} disabled={submitting} onChange={(e) => setInScope(e.currentTarget.value)} />
          <Textarea label="Out of scope (one per line)" placeholder={"Third-party services\nDenial of service testing"} minRows={2}
            value={outOfScope} disabled={submitting} onChange={(e) => setOutOfScope(e.currentTarget.value)} />
          <Textarea label="Safe harbor and rules (optional)" description="Shown on the public program page. Leave empty for the standard terms."
            minRows={2} value={policy} disabled={submitting} onChange={(e) => setPolicy(e.currentTarget.value)} />
          <StepUpCodeInput value={code} onChange={setCode} disabled={submitting}
            description="Creating a program is an owner action and needs a fresh authenticator code." />
          {error && <Alert color="red" variant="light">{error}</Alert>}
          <Group justify="flex-end" mt="sm">
            <Button variant="subtle" color="gray" onClick={close} disabled={submitting}>Cancel</Button>
            <Button type="submit" color="teal" loading={submitting}>Create program</Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
