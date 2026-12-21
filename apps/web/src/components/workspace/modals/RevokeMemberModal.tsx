"use client";

import React, { useState } from "react";
import { Alert, Box, Button, Group, Modal, Stack, Text } from "@mantine/core";
import { TrashIcon } from "../icons";
import type { TriageMemberItem } from "../types";
import { offboardServerDefender, type OffboardResult } from "../storage";
import { StepUpCodeInput } from "../StepUpCodeInput";

export interface RevokeMemberModalProps {
  removeMemberTarget: TriageMemberItem | null;
  organizationId: string;
  onClose: () => void;
  /** Called with the server's offboarding result so the caller can reload members and flag re-wraps. */
  onRemoved: (member: TriageMemberItem, result: OffboardResult) => void;
}

/**
 * FR-3.8a / FR-1.3c (3): removes a defender from a program. The server deactivates the membership,
 * bumps the program recipient-set version and deletes the member's REPORT_RECIPIENT rows. Reports
 * they could read still hold ciphertext encrypted to their key until they are re-wrapped (FR-3.8b).
 */
export function RevokeMemberModal({ removeMemberTarget, organizationId, onClose, onRemoved }: RevokeMemberModalProps) {
  const [code, setCode] = useState("");
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (removing) return;
    setCode("");
    setError(null);
    onClose();
  };

  const confirm = async () => {
    if (!removeMemberTarget) return;
    if (!removeMemberTarget.programId) {
      setError("This member's program is unknown. Reload the member list and try again.");
      return;
    }
    setRemoving(true);
    setError(null);
    try {
      const result = await offboardServerDefender({
        orgId: organizationId,
        programId: removeMemberTarget.programId,
        defenderId: removeMemberTarget.id,
        totpCode: code,
      });
      setCode("");
      onRemoved(removeMemberTarget, result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The member could not be removed.");
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Modal
      opened={!!removeMemberTarget}
      onClose={close}
      title={
        <Group gap="xs">
          <TrashIcon size={16} color="var(--mantine-color-red-7)" />
          <Text fw={700} c="red.7">Remove from program</Text>
        </Group>
      }
      centered
      styles={{ content: { backgroundColor: "var(--surface-card)" } }}
    >
      <Stack gap="md">
        <Text size="sm" style={{ color: "var(--text-primary)" }}>
          Remove <strong>{removeMemberTarget?.name}</strong> ({removeMemberTarget?.email}) from{" "}
          <strong>{removeMemberTarget?.programName}</strong>?
        </Text>
        <Box p="sm" style={{ backgroundColor: "var(--surface-subtle)", borderRadius: "var(--radius-md)", border: "1px solid var(--border-subtle)" }}>
          <Text size="xs" c="dimmed" style={{ lineHeight: 1.5 }}>
            They lose access straight away and are left out of new reports. Existing reports they could read
            still need re-encrypting without their key: Settings, Keys, Re-encrypt reports.
          </Text>
        </Box>
        <StepUpCodeInput value={code} onChange={setCode} disabled={removing}
          description="Removing a member is an owner action and needs a fresh authenticator code." />
        {error && <Alert color="red" variant="light">{error}</Alert>}
        <Group justify="flex-end" mt="sm">
          <Button variant="subtle" color="gray" onClick={close} disabled={removing}>Cancel</Button>
          <Button color="red" loading={removing} onClick={() => void confirm()}>Remove member</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
