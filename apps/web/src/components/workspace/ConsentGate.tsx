"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Checkbox, Stack } from "@mantine/core";
import { SitePage } from "@/components/site/SitePage";
import { Note } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { acceptCurrentConsent, getConsentStatus, type PendingConsentStatus } from "@/lib/security-api";

/**
 * One-time gate shown to existing signed-in users when new legal terms (or privacy policy)
 * are published in `apps/api/legal/`. Renders children immediately while nothing is required.
 * `inPage` leaves out the site header and footer, for a page that already has them.
 * Settings stays open (`exempt`): whoever refuses must still be able to export or delete their account.
 */
export function ConsentGate({ userId, onSignOut, exempt = false, inPage = false, children }: { userId?: string; onSignOut: () => void; exempt?: boolean; inPage?: boolean; children: ReactNode }) {
  const [status, setStatus] = useState<PendingConsentStatus | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void getConsentStatus()
      .then((res) => { if (live) setStatus(res); })
      .catch(() => { if (live) setStatus({ required: false, pending: { terms: null, privacy: null } }); });
    return () => { live = false; };
  }, [userId]);

  if (exempt || !status?.required) return <>{children}</>;

  const { terms, privacy } = status.pending;
  const submit = async () => {
    setError(null);
    setSaving(true);
    try {
      await acceptCurrentConsent({
        ...(terms ? { acceptedTermsVersion: terms } : {}),
        ...(privacy ? { acceptedPrivacyVersion: privacy } : {}),
      });
      setStatus({ required: false, pending: { terms: null, privacy: null } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your acceptance could not be recorded.");
    } finally {
      setSaving(false);
    }
  };

  const ask = (
    <section style={{ maxWidth: 520, margin: "var(--space-8) auto", padding: "var(--space-6)", border: "1px solid var(--line)", borderRadius: "var(--radius-m)" }}>
      <Stack gap="md">
        <h1 style={{ margin: 0, fontSize: "var(--type-h2)" }}>We have updated our terms.</h1>
        <p style={{ margin: 0, color: "var(--ink-2)" }}>
          Before continuing, please review and accept the updated{" "}
          {terms && <Link href="/terms" target="_blank" rel="noreferrer">Terms of Use (v{terms})</Link>}
          {terms && privacy && " and "}
          {privacy && <Link href="/privacy" target="_blank" rel="noreferrer">Privacy Policy (v{privacy})</Link>}.
        </p>
        <Checkbox
          checked={agreed}
          onChange={(e) => setAgreed(e.currentTarget.checked)}
          label="I have read and accept the updated documents above."
        />
        {error && <Note kind="bad" title="Could not record acceptance">{error}</Note>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
          <Button disabled={!agreed || saving} onClick={() => void submit()}>
            {saving ? "Saving..." : "Accept and continue"}
          </Button>
          <Button kind="quiet" onClick={onSignOut}>Sign out</Button>
          <ButtonLink kind="quiet" href="/settings#account">Export or delete my account</ButtonLink>
        </div>
      </Stack>
    </section>
  );
  return inPage ? ask : <SitePage footer={false}>{ask}</SitePage>;
}
