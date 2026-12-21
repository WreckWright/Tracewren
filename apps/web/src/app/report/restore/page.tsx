"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Container,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  Textarea,
  Title,
} from "@mantine/core";
import {
  decryptGuestRecoveryPackage,
  GuestRecoveryBundleInner,
  GuestRecoveryPackage,
} from "@/lib/openpgp-v6";
import { saveEncryptedKey } from "@/lib/key-vault";

export default function GuestReportRestorePage() {
  const router = useRouter();
  const [rawJson, setRawJson] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState<GuestRecoveryBundleInner | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawJson(reader.result);
        setError(null);
      }
    };
    reader.readAsText(file);
  };

  const handleRestore = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setRestoring(true);
    try {
      const parsed = JSON.parse(rawJson) as GuestRecoveryPackage;
      if (
        !parsed ||
        parsed.version !== 1 ||
        parsed.format !== "openpgp-symenc-seipdv2" ||
        !parsed.encrypted_recovery_bundle
      ) {
        throw new Error("Invalid .bbt-recovery.json package format.");
      }
      const inner = await decryptGuestRecoveryPackage(parsed, passphrase);

      // FR-1.6b / FR-3.2: Persist ONLY the Argon2id-protected OpenPGP v6 private key in IndexedDB.
      // Never write the guest bearer token or private key into sessionStorage/localStorage.
      let fingerprint = (parsed.key_fingerprint || "").trim().toLowerCase();
      let publicKeyArmored = "";
      if (!/^[0-9a-f]{64}$/.test(fingerprint)) {
        const openpgp = await import("openpgp");
        const privKey = await openpgp.readPrivateKey({ armoredKey: inner.armored_private_key });
        fingerprint = privKey.getFingerprint().toLowerCase();
        publicKeyArmored = privKey.toPublic().armor();
      }
      await saveEncryptedKey({
        fingerprint,
        userId: `guest:${inner.report_id}`,
        label: `Guest report ${inner.report_id}`,
        publicKeyArmored,
        privateKeyArmored: inner.armored_private_key,
        createdAt: new Date().toISOString(),
      });

      setRestored(inner);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not decrypt recovery package. Verify your file and passphrase.",
      );
    } finally {
      setRestoring(false);
    }
  };

  return (
    <Box py={48} px="md" style={{ minHeight: "100vh", background: "var(--canvas-bg)" }}>
      <Container size="sm">
        <Stack gap="lg">
          <Group justify="space-between" align="center">
            <Box>
              <Text size="xs" fw={700} tt="uppercase" c="teal">
                BugBountyTracker · Zero-Knowledge Guest Recovery (FR-1.6e)
              </Text>
              <Title order={2} mt={4}>
                Restore Guest Report Session
              </Title>
            </Box>
            <Button component={Link} href="/programs" variant="subtle" size="xs" color="gray">
              Public Programs
            </Button>
          </Group>

          <Alert color="teal" variant="light" title="100% Local Browser Decryption">
            Your <code>.bbt-recovery.json</code> file and passphrase are processed strictly inside your browser memory.
            Zero bytes of your recovery file or private key are ever transmitted to BugBountyTracker servers.
          </Alert>

          <Paper p="lg" radius="md" withBorder>
            <form onSubmit={handleRestore}>
              <Stack gap="md">
                <Box>
                  <Text size="sm" fw={600} mb={6}>
                    Upload Recovery File (.bbt-recovery.json)
                  </Text>
                  <input
                    type="file"
                    accept=".json,.bbt-recovery.json"
                    aria-label="Upload .bbt-recovery.json recovery file"
                    onChange={handleFileChange}
                    style={{ maxWidth: "100%", width: "100%" }}
                  />
                </Box>

                <Textarea
                  label="Or paste .bbt-recovery.json contents"
                  placeholder='{"version":1,"format":"openpgp-symenc-seipdv2",...}'
                  minRows={5}
                  value={rawJson}
                  onChange={(e) => setRawJson(e.currentTarget.value)}
                  required
                />

                <PasswordInput
                  label="Recovery Passphrase"
                  placeholder="Enter the passphrase you chose during submission"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.currentTarget.value)}
                  required
                />

                {error && (
                  <Alert color="red" variant="light" title="Recovery failed">
                    {error}
                  </Alert>
                )}

                <Button
                  type="submit"
                  color="teal"
                  loading={restoring}
                  disabled={!rawJson.trim() || !passphrase}
                >
                  Decrypt Recovery Package Locally
                </Button>
              </Stack>
            </form>
          </Paper>

          {restored && (
            <Paper p="lg" radius="md" withBorder data-testid="restored-session-card">
              <Stack gap="sm">
                <Text size="sm" fw={700} c="teal">
                  Session Restored Locally
                </Text>
                <Text size="sm">
                  Report ID: <code>{restored.report_id}</code>
                </Text>
                <Text size="xs" c="dimmed">
                  Your encrypted private key has been saved securely in this browser. Your access token stays only in memory
                  for this visit and is never saved to browser storage.
                </Text>
                <Group>
                  <Button
                    color="teal"
                    onClick={() =>
                      router.push(
                        `/report/track/${encodeURIComponent(restored.report_id)}#token=${encodeURIComponent(restored.access_token)}`,
                      )
                    }
                  >
                    Open Guest Report Tracker
                  </Button>
                </Group>
              </Stack>
            </Paper>
          )}
        </Stack>
      </Container>
    </Box>
  );
}
