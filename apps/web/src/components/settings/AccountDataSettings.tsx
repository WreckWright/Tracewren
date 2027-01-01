"use client";

import { useState } from "react";
import { Checkbox, PasswordInput, Stack, TextInput } from "@mantine/core";
import { Note } from "@/components/ui/Bits";
import { AccountExport } from "./AccountExport";
import { Button, ButtonLink } from "@/components/ui/Button";
import { clearCachedAuthUser } from "@/lib/auth-session-cache";
import { deleteAccount, listOwnedWorkspaces, type OwnedWorkspace } from "@/lib/security-api";

/** GDPR Art. 15 / 17 / 20: self-service account data export and account deletion. */
export function AccountDataSettings({ userId, email, mfaEnabled }: { userId: string; email: string; mfaEnabled: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [owned, setOwned] = useState<OwnedWorkspace[]>([]);
  const [agreed, setAgreed] = useState(false);
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const blocked = owned.filter((w) => w.next !== "CLOSES");
  const closing = owned.filter((w) => w.next === "CLOSES");

  // What their workspaces need is shown before they type anything, not as a refusal afterwards.
  const onStart = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      setOwned(await listOwnedWorkspaces());
      setAgreed(false);
      setConfirming(true);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Your workspaces could not be checked.");
    } finally {
      setDeleting(false);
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
        ...(closing.length ? { closeWorkspaces: closing.map((w) => w.organizationId) } : {}),
      });
      clearCachedAuthUser();
      window.location.replace("/auth/login");
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Your account could not be deleted.");
    } finally {
      setDeleting(false);
    }
  };

  const canDelete = Boolean(password && confirmation === "DELETE" && (closing.length === 0 || agreed) && (!mfaEnabled || /^\d{6}$/.test(totpCode.trim())));

  return (
    <Stack gap="lg">
      <AccountExport email={email} userId={userId} />

      <Stack gap="xs" style={{ borderTop: "1px solid var(--line)", paddingTop: "var(--space-5)" }}>
        <h3 style={{ margin: 0, fontSize: "var(--type-h3)" }}>Delete your account</h3>
        <p style={{ margin: 0, color: "var(--ink-2)" }}>
          This signs out every device, revokes your keys, and erases your personal details. If you own a workspace with other people in it, hand it over first. If you are the only person there, it closes with your account. You cannot leave while you are the only person in a team who can read a program&apos;s reports. If you appear in an audit log, an empty account without your name or email stays, because the log cannot be changed. Reports you sent, and a public thank-you with the name you chose, stay with the team.
        </p>
        {!confirming ? (
          <div>
            <Button kind="danger" disabled={deleting} onClick={() => void onStart()}>Delete my account</Button>
            {deleteError && <Note kind="bad" title="Could not start">{deleteError}</Note>}
          </div>
        ) : blocked.length > 0 ? (
          <Stack gap="sm">
            {blocked.map((w) => w.next === "HAND_OVER" ? (
              <Note key={w.organizationId} kind="wait" title={`Hand over ${w.name} first.`} action={<ButtonLink kind="quiet" href="/workspace?view=people">Open the team</ButtonLink>}>Other people work there and you are its only owner. On the Team page, choose Role next to one of them, then make them the owner.</Note>
            ) : (
              <Note key={w.organizationId} kind="wait" title={`${w.name} has ${w.openReports} open ${w.openReports === 1 ? "report" : "reports"}.`} action={<ButtonLink kind="quiet" href="/workspace">Open the reports</ButtonLink>}>You are the only person there. Close {w.openReports === 1 ? "it" : "them"} first, so no researcher is left without an answer.</Note>
            ))}
            <div><Button kind="quiet" onClick={() => setConfirming(false)}>Keep my account</Button></div>
          </Stack>
        ) : (
          <Stack gap="sm" style={{ maxWidth: 400 }}>
            {closing.length > 0 && (
              <>
                <Note kind="wait" title={`${closing.map((w) => w.name).join(", ")} will close.`}>Nobody else works there. Its programs leave the public list and take no more reports. Closed reports and the audit log stay stored, and nobody can open the workspace again.</Note>
                <Checkbox label={closing.length === 1 ? `Close ${closing[0].name} for good` : "Close these workspaces for good"} checked={agreed} onChange={(e) => setAgreed(e.currentTarget.checked)} />
              </>
            )}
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
