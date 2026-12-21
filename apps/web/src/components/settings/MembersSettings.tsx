"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Group, Stack, Table, Text } from "@mantine/core";
import type { ProgramItem, TriageMemberItem } from "@/components/workspace/types";
import { formatRole } from "@/components/workspace/types";
import { fetchServerDefenders, fetchServerPrograms, type OffboardResult } from "@/components/workspace/storage";
import { InviteMemberModal } from "@/components/workspace/modals/InviteMemberModal";
import { RevokeMemberModal } from "@/components/workspace/modals/RevokeMemberModal";

export interface MembersSettingsProps {
  organizationId: string;
  canManage: boolean;
  /** Called when a removal leaves reports that must be re-encrypted. */
  onRewrapNeeded: (reportIds: string[]) => void;
}

/** FR-3.8a program membership: who can read reports, and adding or removing them (owner/admin, step-up). */
export function MembersSettings({ organizationId, canManage, onRewrapNeeded }: MembersSettingsProps) {
  const [members, setMembers] = useState<TriageMemberItem[] | null>(null);
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<TriageMemberItem | null>(null);

  const load = useCallback(
    () => Promise.all([fetchServerDefenders(organizationId), fetchServerPrograms(organizationId)]),
    [organizationId],
  );
  const apply = useCallback(([m, p]: [TriageMemberItem[] | null, ProgramItem[] | null]) => {
    setError(m === null ? "Members could not be loaded. Check your connection and try again." : null);
    setMembers(m ?? []);
    setPrograms(p ?? []);
  }, []);
  const reload = useCallback(async () => apply(await load()), [apply, load]);

  useEffect(() => {
    let live = true;
    void load().then((r) => live && apply(r));
    return () => {
      live = false;
    };
  }, [load, apply]);

  const handleRemoved = (member: TriageMemberItem, result: OffboardResult) => {
    setRemoveTarget(null);
    setNotice(
      result.rewrapRequired
        ? `${member.name} was removed. ${result.affectedReportIds.length} report(s) still need re-encrypting so they can no longer read them.`
        : `${member.name} was removed.`,
    );
    if (result.rewrapRequired) onRewrapNeeded(result.affectedReportIds);
    void reload();
  };

  return (
    <Stack gap="md">
      {error && <Alert color="red" variant="light">{error}</Alert>}
      {notice && (
        <Alert color="teal" variant="light" withCloseButton onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {canManage && (
        <Group>
          <Button size="sm" color="teal" styles={{ root: { minHeight: "var(--target-min-height)" } }} onClick={() => setInviteOpen(true)} disabled={programs.length === 0}>
            Invite member
          </Button>
          {programs.length === 0 && <Text size="sm" c="dimmed">Create a program first; members are invited to a program.</Text>}
        </Group>
      )}
      {members === null ? (
        <Text size="sm" c="dimmed">Loading members.</Text>
      ) : members.length === 0 ? (
        <Text size="sm" c="dimmed">No members yet.</Text>
      ) : (
        <Table.ScrollContainer minWidth={520}>
          <Table verticalSpacing="sm" highlightOnHover={false}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Member</Table.Th>
                <Table.Th>Role</Table.Th>
                <Table.Th>Program</Table.Th>
                <Table.Th>Encryption key</Table.Th>
                {canManage && <Table.Th aria-label="Actions" />}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {members.map((m) => (
                <Table.Tr key={m.id}>
                  <Table.Td>
                    <Text size="sm" fw={600}>{m.name}</Text>
                    <Text size="xs" c="dimmed">{m.email}</Text>
                  </Table.Td>
                  <Table.Td><Text size="sm">{formatRole(m.role)}</Text></Table.Td>
                  <Table.Td><Text size="sm">{m.programName}</Text></Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={m.keyFingerprint ? "teal" : "orange"} radius="sm">
                      {m.keyFingerprint ? "Active key" : "No key registered"}
                    </Badge>
                  </Table.Td>
                  {canManage && (
                    <Table.Td>
                      {m.programId && (
                        <Button size="xs" variant="subtle" color="red" styles={{ root: { minHeight: "var(--target-min-height)" } }} onClick={() => setRemoveTarget(m)}>
                          Remove
                        </Button>
                      )}
                    </Table.Td>
                  )}
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      <InviteMemberModal
        opened={inviteOpen}
        onClose={() => setInviteOpen(false)}
        organizationId={organizationId}
        programsList={programs}
        onInvited={() => void reload()}
      />
      <RevokeMemberModal removeMemberTarget={removeTarget} organizationId={organizationId} onClose={() => setRemoveTarget(null)} onRemoved={handleRemoved} />
    </Stack>
  );
}
