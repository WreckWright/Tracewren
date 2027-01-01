"use client";

import { useState } from "react";
import { PasswordInput, Stack, TextInput } from "@mantine/core";
import { Note } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { clearCachedAuthUser } from "@/lib/auth-session-cache";
import { deleteAccount, exportAccountData } from "@/lib/security-api";

/** GDPR Art. 15 / 17 / 20: self-service account data export and account deletion. */
export function AccountDataSettings({ email, mfaEnabled }: { email: string; mfaEnabled: boolean }) {
  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const onExport = async () => {
    setExporting(true);
    setExportError(null);
    setExportDone(false);
    try {
      const data = await exportAccountData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "wreckwren-account-export.json";
      a.click();
      URL.revokeObjectURL(url);
      setExportDone(true);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Your account data could not be exported.");
    } finally {
      setExporting(false);
    }
  };

  const onDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount({
        password,
        ...(mfaEnabled ? { totpCode: totpCode.trim() } : {}),
        confirmation: "DELETE",
      });
      clearCachedAuthUser();
      window.location.replace("/auth/login");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Your account could not be deleted.");
    } finally {
      setDeleting(false);
    }
  };

  const canDelete = Boolean(password && confirmation === "DELETE" && (!mfaEnabled || /^\d{6}$/.test(totpCode.trim())));

  return (
    <Stack gap="lg">
      <Stack gap="xs">
        <h3 style={{ margin: 0, fontSize: "var(--type-h3)" }}>Export your account data</h3>
        <p style={{ margin: 0, color: "var(--ink-2)" }}>
          Download a JSON copy of your profile ({email}), legal consents, public keys, active sessions, and workspace memberships. Encrypted report bodies remain sealed to your browser key.
        </p>
        <div>
          <Button kind="quiet" disabled={exporting} onClick={() => void onExport()}>
            {exporting ? "Preparing export..." : "Download JSON export"}
          </Button>
        </div>
        {exportDone && <Note kind="ok" title="Export downloaded">Your export (wreckwren-account-export.json) has been saved to your device.</Note>}
        {exportError && <Note kind="bad" title="Export failed">{exportError}</Note>}
      </Stack>

      <Stack gap="xs" style={{ borderTop: "1px solid var(--line)", paddingTop: "var(--space-5)" }}>
        <h3 style={{ margin: 0, fontSize: "var(--type-h3)" }}>Delete your account</h3>
        <p style={{ margin: 0, color: "var(--ink-2)" }}>
          This signs out every device, revokes your keys, and erases your personal details. You cannot do this while you are the only owner of a workspace, or the only person who can read a program&apos;s reports. If you appear in an audit log, an empty account without your name or email stays, because the log cannot be changed. Reports you sent, and a public thank-you with the name you chose, stay with the team.
        </p>
        {!confirming ? (
          <div>
            <Button kind="danger" onClick={() => setConfirming(true)}>Delete my account</Button>
          </div>
        ) : (
          <Stack gap="sm" style={{ maxWidth: 400 }}>
            <PasswordInput
              label="Current password"
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              autoComplete="current-password"
            />
            {mfaEnabled && (
              <TextInput
                label="6-digit authenticator code"
                value={totpCode}
                onChange={(e) => setTotpCode(e.currentTarget.value)}
                inputMode="numeric"
                maxLength={6}
              />
            )}
            <TextInput
              label="Type DELETE to confirm"
              value={confirmation}
              onChange={(e) => setConfirmation(e.currentTarget.value)}
              placeholder="DELETE"
            />
            {deleteError && <Note kind="bad" title="Could not delete account">{deleteError}</Note>}
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <Button kind="danger" disabled={!canDelete || deleting} onClick={() => void onDelete()}>
                {deleting ? "Deleting..." : "Confirm account deletion"}
              </Button>
              <Button kind="quiet" disabled={deleting} onClick={() => { setConfirming(false); setDeleteError(null); }}>
                Cancel
              </Button>
            </div>
          </Stack>
        )}
      </Stack>
    </Stack>
  );
}
