"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Group, PasswordInput, Stack, Table, Text } from "@mantine/core";
import { StepUpCodeInput } from "@/components/workspace/StepUpCodeInput";
import { formatFingerprint } from "@/lib/security-txt";
import { createReplacementKey, downloadTextFile, listMyKeys, revokeMyKey, type UserKeyRow } from "@/lib/settings-api";

export interface KeysSettingsProps {
  userName: string;
  userEmail: string;
  onRewrapNeeded: (reportIds: string[]) => void;
}

/**
 * FR-3.1 / FR-3.8a (3): the user's own encryption keys. Revoking a lost or compromised key removes it
 * from every report it could read; a replacement is generated in this browser and only its public half
 * is uploaded.
 */
export function KeysSettings({ userName, userEmail, onRewrapNeeded }: KeysSettingsProps) {
  const [keys, setKeys] = useState<UserKeyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<UserKeyRow | null>(null);
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");

  const load = useCallback(async (): Promise<{ keys: UserKeyRow[]; error: string | null }> => {
    try {
      return { keys: await listMyKeys(), error: null };
    } catch (err) {
      return { keys: [], error: err instanceof Error ? err.message : "Your keys could not be loaded." };
    }
  }, []);
  const apply = useCallback((r: { keys: UserKeyRow[]; error: string | null }) => {
    setKeys(r.keys);
    setError(r.error);
  }, []);
  const reload = useCallback(async () => apply(await load()), [apply, load]);

  useEffect(() => {
    let live = true;
    void load().then((r) => live && apply(r));
    return () => {
      live = false;
    };
  }, [load, apply]);

  const revoke = async () => {
    if (!revoking || busy) return;
    if (!/^\d{6}$/.test(totp)) return setError("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setError(null);
    try {
      const result = await revokeMyKey(revoking.id, totp);
      const reportIds = result.organizations.flatMap((o) => o.affectedReportIds);
      setNotice(
        result.rewrapRequired
          ? `Key revoked and removed from ${reportIds.length} report(s). Those reports need re-encrypting, and you need a new key to read new reports.`
          : "Key revoked. Generate a new key to keep reading new reports.",
      );
      if (reportIds.length) onRewrapNeeded(reportIds);
      setRevoking(null);
      setTotp("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The key could not be revoked.");
    } finally {
      setBusy(false);
    }
  };

  const generate = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    if (busy) return;
    if (passphrase.length < 12) return setError("Use a passphrase of at least 12 characters.");
    if (passphrase !== confirm) return setError("The passphrases do not match.");
    setBusy(true);
    setError(null);
    try {
      const created = await createReplacementKey({ name: userName, email: userEmail, passphrase });
      downloadTextFile(`bbt-private-key-${created.fingerprint.slice(0, 16)}.asc`, created.privateKeyArmored);
      setNotice("New key registered. Your private key was downloaded; keep it and its passphrase somewhere safe. It is not stored on the server.");
      setPassphrase("");
      setConfirm("");
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The new key could not be created.");
    } finally {
      setBusy(false);
    }
  };

  const hasActive = keys?.some((k) => k.isActive) ?? false;
  return (
    <Stack gap="md">
      {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}
      {notice && (
        <Alert color="teal" variant="light" withCloseButton onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {keys && keys.length > 0 && (
        <Table.ScrollContainer minWidth={480}>
          <Table verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Fingerprint</Table.Th>
                <Table.Th>Status</Table.Th>
                <Table.Th>Added</Table.Th>
                <Table.Th aria-label="Actions" />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {keys.map((k) => (
                <Table.Tr key={k.id}>
                  <Table.Td><Text size="xs" ff="monospace" style={{ wordBreak: "break-all" }}>{formatFingerprint(k.fingerprint)}</Text></Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={k.isActive ? "teal" : "gray"} radius="sm">{k.isActive ? "Active" : "Revoked"}</Badge>
                  </Table.Td>
                  <Table.Td><Text size="sm">{new Date(k.createdAt).toLocaleDateString()}</Text></Table.Td>
                  <Table.Td>
                    {k.isActive && (
                      <Button size="xs" variant="subtle" color="red" styles={{ root: { minHeight: "var(--target-min-height)" } }} onClick={() => { setRevoking(k); setTotp(""); }}>
                        Revoke
                      </Button>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
      {keys && keys.length === 0 && !error && <Text size="sm" c="dimmed">You have no encryption keys yet.</Text>}

      {revoking && (
        <Stack role="group" aria-label="Confirm key revocation" gap="sm" p="md" style={{ border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)" }}>
          <Text size="sm">
            Revoke only if the key or its passphrase is lost or exposed. It will be removed from every report it can read in all
            your organizations, and those reports will need re-encrypting.
          </Text>
          <StepUpCodeInput value={totp} onChange={setTotp} />
          <Group gap="xs">
            <Button color="red" size="sm" styles={{ root: { minHeight: "var(--target-min-height)" } }} loading={busy} onClick={revoke}>Revoke key</Button>
            <Button variant="subtle" color="gray" size="sm" styles={{ root: { minHeight: "var(--target-min-height)" } }} onClick={() => setRevoking(null)} disabled={busy}>Cancel</Button>
          </Group>
        </Stack>
      )}

      {!hasActive && keys !== null && (
        <form onSubmit={generate} noValidate>
          <Stack gap="sm">
            <Text size="sm" fw={600}>Generate a new key</Text>
            <PasswordInput label="Passphrase" description="At least 12 characters. It protects the private key file." value={passphrase} onChange={(e) => setPassphrase(e.currentTarget.value)} autoComplete="new-password" required />
            <PasswordInput label="Confirm passphrase" value={confirm} onChange={(e) => setConfirm(e.currentTarget.value)} autoComplete="new-password" required />
            <Group>
              <Button type="submit" size="sm" color="teal" styles={{ root: { minHeight: "var(--target-min-height)" } }} loading={busy}>Generate and download</Button>
            </Group>
          </Stack>
        </form>
      )}
    </Stack>
  );
}
