"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, FileButton, Group, PasswordInput, Stack, Table, Text, Textarea } from "@mantine/core";
import { createReportRewrapper } from "@/lib/openpgp-v6";
import { listPendingRewraps, rewrapOneReport, type PendingRewrap } from "@/lib/report-rewrap";

type RowStatus = { state: "done" } | { state: "failed"; message: string } | { state: "working" };

export interface RewrapSettingsProps {
  organizationId: string;
  /** Report ids that just became stale in this session, so the list refreshes when they appear. */
  queuedReportIds: string[];
  canManage: boolean;
}

/**
 * FR-3.8b: re-encrypts reports still readable only by an older set of keys. Runs entirely in this browser
 * with the defender's own private key; the server receives ciphertext only and checks the inventory is complete.
 */
export function RewrapSettings({ organizationId, queuedReportIds }: RewrapSettingsProps) {
  const [pending, setPending] = useState<PendingRewrap[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [privateKey, setPrivateKey] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Record<string, RowStatus>>({});

  const reload = useCallback(async () => {
    try {
      setPending(await listPendingRewraps(organizationId));
      setError(null);
    } catch (err) {
      setPending([]);
      setError(err instanceof Error ? err.message : "Reports awaiting re-encryption could not be loaded.");
    }
  }, [organizationId]);

  useEffect(() => {
    void reload();
  }, [reload, queuedReportIds.length]);

  const mine = (pending ?? []).filter((p) => p.callerCanRewrap);

  const run = async () => {
    if (busy || mine.length === 0) return;
    if (!privateKey.includes("BEGIN PGP PRIVATE KEY BLOCK")) return setError("Load your private key file (.asc) first.");
    setBusy(true);
    setError(null);
    let rewrapper;
    try {
      rewrapper = await createReportRewrapper({ privateKeyArmored: privateKey, passphrase });
    } catch {
      setBusy(false);
      return setError("The key could not be unlocked. Check the file and passphrase.");
    }
    for (const report of mine) {
      setStatus((s) => ({ ...s, [report.reportId]: { state: "working" } }));
      try {
        await rewrapOneReport(organizationId, report.reportId, rewrapper);
        setStatus((s) => ({ ...s, [report.reportId]: { state: "done" } }));
      } catch (err) {
        setStatus((s) => ({ ...s, [report.reportId]: { state: "failed", message: err instanceof Error ? err.message : "Failed" } }));
      }
    }
    setPassphrase("");
    setBusy(false);
    await reload();
  };

  if (pending === null) return <Text size="sm" c="dimmed">Checking for reports that need re-encrypting.</Text>;
  return (
    <Stack gap="md">
      {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}
      {pending.length === 0 ? (
        <Text size="sm" c="dimmed">Every report is encrypted for the current set of keys.</Text>
      ) : (
        <>
          <Table.ScrollContainer minWidth={420}>
            <Table verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Report</Table.Th>
                  <Table.Th>Program</Table.Th>
                  <Table.Th>Status</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {pending.map((p) => {
                  const s = status[p.reportId];
                  return (
                    <Table.Tr key={p.reportId}>
                      <Table.Td><Text size="sm" ff="monospace">{p.displayId ?? p.reportId.slice(0, 8)}</Text></Table.Td>
                      <Table.Td><Text size="sm">{p.programSlug}</Text></Table.Td>
                      <Table.Td>
                        {s?.state === "failed" ? (
                          <Text size="xs" c="red">{s.message}</Text>
                        ) : s?.state === "working" ? (
                          <Badge variant="light" color="gray" radius="sm">Re-encrypting</Badge>
                        ) : p.callerCanRewrap ? (
                          <Badge variant="light" color="orange" radius="sm">Needs re-encrypting</Badge>
                        ) : (
                          <Text size="xs" c="dimmed">A defender with a key on this report must do it</Text>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
          {mine.length > 0 && (
            <Stack gap="sm">
              <Group gap="xs" align="flex-end">
                <FileButton onChange={(file) => file && void file.text().then(setPrivateKey)} accept=".asc,text/plain">
                  {(props) => (
                    <Button {...props} size="sm" variant="default" styles={{ root: { minHeight: "var(--target-min-height)" } }}>
                      Load private key file
                    </Button>
                  )}
                </FileButton>
                {privateKey && <Text size="xs" c="dimmed">Key loaded in this browser only.</Text>}
              </Group>
              <Textarea
                label="Or paste your private key"
                minRows={2}
                maxRows={4}
                autosize={false}
                value={privateKey}
                onChange={(e) => setPrivateKey(e.currentTarget.value)}
                styles={{ input: { fontFamily: "var(--font-mono)", fontSize: "var(--type-micro)" } }}
              />
              <PasswordInput label="Key passphrase" value={passphrase} onChange={(e) => setPassphrase(e.currentTarget.value)} autoComplete="current-password" />
              <Group>
                <Button size="sm" color="teal" styles={{ root: { minHeight: "var(--target-min-height)" } }} loading={busy} onClick={run}>
                  Re-encrypt {mine.length} report{mine.length === 1 ? "" : "s"}
                </Button>
              </Group>
            </Stack>
          )}
        </>
      )}
    </Stack>
  );
}
