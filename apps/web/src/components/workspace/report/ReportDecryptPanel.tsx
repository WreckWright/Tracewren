"use client";

import React, { useEffect, useState } from "react";
import { Alert, Button, Group, Paper, PasswordInput, Stack, Text, Textarea } from "@mantine/core";
import { LockIcon } from "../icons";
import { listEncryptedKeys, saveEncryptedKey } from "@/lib/key-vault";

export interface ReportDecryptPanelProps {
  onUnlock: (privateKeyArmored: string, passphrase: string) => Promise<void>;
  unlocking: boolean;
  error: string | null;
}

export function ReportDecryptPanel({ onUnlock, unlocking, error }: ReportDecryptPanelProps) {
  const [privateKeyArmored, setPrivateKeyArmored] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [vaultSavedCount, setVaultSavedCount] = useState(0);
  const [vaultNote, setVaultNote] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listEncryptedKeys()
      .then((keys) => {
        if (cancelled) return;
        setVaultSavedCount(keys.length);
        if (keys.length > 0 && !privateKeyArmored) {
          setPrivateKeyArmored(keys[0].privateKeyArmored);
        }
      })
      .catch(() => {
        // IndexedDB unavailable in SSR/private mode
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveToVault = async () => {
    if (!privateKeyArmored.includes("-----BEGIN PGP PRIVATE KEY BLOCK-----")) return;
    try {
      const openpgp = await import("openpgp");
      const parsed = await openpgp.readPrivateKey({ armoredKey: privateKeyArmored.trim() });
      const fp = parsed.getFingerprint().toLowerCase();
      await saveEncryptedKey({
        fingerprint: fp,
        userId: "local-defender",
        label: "Workspace Encrypted Key",
        publicKeyArmored: parsed.toPublic().armor(),
        privateKeyArmored: privateKeyArmored.trim(),
        createdAt: new Date().toISOString(),
      });
      setVaultSavedCount((c) => Math.max(1, c));
      setVaultNote("Argon2id-encrypted OpenPGP v6 private key saved to browser IndexedDB vault (passphrase is never stored).");
    } catch (err: unknown) {
      setVaultNote(err instanceof Error ? err.message : "Could not persist key to IndexedDB in this browser.");
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPrivateKeyArmored(reader.result);
      }
    };
    reader.readAsText(file);
  };

  return (
    <Paper
      p="md"
      radius="md"
      mb={18}
      style={{
        backgroundColor: "var(--surface-subtle, #f8f9fa)",
        border: "1px solid var(--border-contrast, #dee2e6)",
      }}
      data-testid="report-decrypt-panel"
    >
      <Stack gap="xs">
        <Group justify="space-between" align="center" wrap="wrap">
          <Group gap={6}>
            <LockIcon size={14} color="#1E4034" />
            <Text size="sm" fw={700}>
              Zero-Knowledge OpenPGP v6 Payload Locked (FR-5.1)
            </Text>
          </Group>
          <Text size="xs" c="dimmed">
            Decryption runs strictly in your browser — your private key never leaves this device.
          </Text>
        </Group>

        <Textarea
          label="Personal or Recovery OpenPGP v6 Private Key (.asc)"
          placeholder="-----BEGIN PGP PRIVATE KEY BLOCK-----"
          minRows={3}
          value={privateKeyArmored}
          onChange={(e) => setPrivateKeyArmored(e.currentTarget.value)}
        />

        <Group align="flex-end" wrap="wrap" gap="sm">
          <input
            type="file"
            accept=".asc,.key,.txt"
            aria-label="Load armored private key file"
            onChange={handleFileUpload}
            style={{ fontSize: "12px" }}
          />
          <PasswordInput
            label="Key Passphrase"
            placeholder="Enter private key passphrase"
            value={passphrase}
            onChange={(e) => setPassphrase(e.currentTarget.value)}
            style={{ flex: 1, minWidth: 220 }}
          />
          <Button
            variant="outline"
            color="gray"
            disabled={!privateKeyArmored.includes("-----BEGIN PGP PRIVATE KEY BLOCK-----")}
            onClick={() => void handleSaveToVault()}
          >
            {vaultSavedCount > 0 ? "Update IndexedDB Key" : "Save Encrypted Key to IndexedDB"}
          </Button>
          <Button
            color="teal"
            loading={unlocking}
            disabled={!privateKeyArmored.trim() || !passphrase}
            onClick={() => void onUnlock(privateKeyArmored, passphrase)}
          >
            Decrypt in Browser
          </Button>
        </Group>

        {vaultNote && (
          <Text size="xs" c="teal">
            {vaultNote}
          </Text>
        )}

        {error && (
          <Alert color="red" variant="light" title="Decryption failed">
            {error}
          </Alert>
        )}
      </Stack>
    </Paper>
  );
}
