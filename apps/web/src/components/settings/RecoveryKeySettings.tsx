"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Group, List, PasswordInput, Stack, Text } from "@mantine/core";
import type { ProgramItem } from "@/components/workspace/types";
import { fetchServerPrograms } from "@/components/workspace/storage";
import { StepUpCodeInput } from "@/components/workspace/StepUpCodeInput";
import { TOTP_CODE_RE } from "@/lib/api-client";
import { generateOpenPgpV6Keypair, runRecoveryKeyDecryptionChallenge } from "@/lib/openpgp-v6";
import { formatFingerprint } from "@/lib/security-txt";
import { downloadTextFile, rotateRecoveryKey, type RecoveryRotationOutcome } from "@/lib/settings-api";

interface PendingKey {
  publicKeyArmored: string;
  fingerprint: string;
}

/**
 * FR-3.8c: replace the organization's offline recovery key on every program. The new key is made and
 * tested in this browser; its private half is downloaded and never uploaded. Existing reports must then
 * be re-encrypted so the new recovery key can open them.
 */
export function RecoveryKeySettings({ organizationId, isOwner, organizationName }: { organizationId: string; isOwner: boolean; organizationName: string }) {
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState<PendingKey | null>(null);
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<RecoveryRotationOutcome[] | null>(null);

  useEffect(() => {
    void fetchServerPrograms(organizationId).then((p) => setPrograms(p ?? []));
  }, [organizationId]);

  if (!isOwner) return <Text size="sm" c="dimmed">Only the organization owner can rotate the recovery key.</Text>;

  const generate = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    if (busy) return;
    if (passphrase.length < 16) return setError("Use a recovery passphrase of at least 16 characters.");
    if (passphrase !== confirm) return setError("The passphrases do not match.");
    setBusy(true);
    setError(null);
    try {
      const kp = await generateOpenPgpV6Keypair({ name: `${organizationName} recovery`, email: "recovery@invalid", passphrase });
      const works = await runRecoveryKeyDecryptionChallenge({ publicKeyArmored: kp.publicKeyArmored, privateKeyArmored: kp.privateKeyArmored, passphrase });
      if (!works) throw new Error("The new recovery key failed its test decryption. Nothing was changed.");
      downloadTextFile(`bbt-recovery-key-${kp.fingerprint.slice(0, 16)}.asc`, kp.privateKeyArmored);
      setPending({ publicKeyArmored: kp.publicKeyArmored, fingerprint: kp.fingerprint });
      setPassphrase("");
      setConfirm("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The recovery key could not be generated.");
    } finally {
      setBusy(false);
    }
  };

  const install = async () => {
    if (!pending || busy) return;
    if (!TOTP_CODE_RE.test(totp)) return setError("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setError(null);
    try {
      const result = await rotateRecoveryKey({
        organizationId,
        programs: programs.map((p) => ({ id: p.id, name: p.name })),
        publicKeyArmored: pending.publicKeyArmored,
        fingerprint: pending.fingerprint,
        totpCode: totp,
      });
      setOutcomes(result);
      if (result.every((o) => o.ok)) setPending(null);
      setTotp("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The recovery key could not be installed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="md">
      {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}
      {outcomes && (
        <Alert color={outcomes.every((o) => o.ok) ? "teal" : "orange"} variant="light">
          <List size="sm" spacing={4}>
            {outcomes.map((o) => (
              <List.Item key={o.programId}>{o.ok ? `${o.programName}: new recovery key installed.` : `${o.programName}: ${o.error}`}</List.Item>
            ))}
          </List>
          <Text size="sm" mt="xs">Existing reports must be re-encrypted before the new recovery key can open them.</Text>
        </Alert>
      )}
      {programs.length === 0 ? (
        <Text size="sm" c="dimmed">There are no programs yet.</Text>
      ) : !pending ? (
        <form onSubmit={generate} noValidate>
          <Stack gap="sm">
            <Text size="sm">
              Rotate if the recovery key file or its passphrase may be exposed, or when the people who held it leave. The new key
              applies to all {programs.length} program(s).
            </Text>
            <PasswordInput label="New recovery passphrase" description="At least 16 characters. Store it apart from the key file." value={passphrase} onChange={(e) => setPassphrase(e.currentTarget.value)} autoComplete="new-password" required />
            <PasswordInput label="Confirm passphrase" value={confirm} onChange={(e) => setConfirm(e.currentTarget.value)} autoComplete="new-password" required />
            <Group>
              <Button type="submit" size="sm" color="teal" styles={{ root: { minHeight: "var(--target-min-height)" } }} loading={busy}>Generate, test and download</Button>
            </Group>
          </Stack>
        </form>
      ) : (
        <Stack gap="sm">
          <Text size="sm">
            New key <Text span ff="monospace" size="xs">{formatFingerprint(pending.fingerprint)}</Text> passed its test decryption and the private key was
            downloaded. Confirm you have stored it, then install it.
          </Text>
          <StepUpCodeInput value={totp} onChange={setTotp} />
          <Group gap="xs">
            <Button size="sm" color="teal" styles={{ root: { minHeight: "var(--target-min-height)" } }} loading={busy} onClick={install}>Install on all programs</Button>
            <Button size="sm" variant="subtle" color="gray" styles={{ root: { minHeight: "var(--target-min-height)" } }} onClick={() => setPending(null)} disabled={busy}>Discard</Button>
          </Group>
        </Stack>
      )}
    </Stack>
  );
}
