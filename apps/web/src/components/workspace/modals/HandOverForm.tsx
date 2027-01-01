"use client";

import { useState } from "react";
import { Stack } from "@mantine/core";
import { Note } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { StepUpCodeInput } from "../StepUpCodeInput";
import type { TriageMemberItem } from "../types";
import { handOverApi } from "../workspace-actions";

/** The owner makes this person the owner and stays as an administrator. */
export function HandOverForm({ member, organizationId, onBack, onDone }: { member: TriageMemberItem; organizationId: string; onBack: () => void; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await handOverApi({ organizationId, defenderId: member.id, totpCode: code });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The workspace was not handed over.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate>
      <Stack gap={18}>
        <Note kind="wait" title={`${member.name} will own this workspace.`}>You become an admin. Only {member.name} can give it back to you.</Note>
        <StepUpCodeInput value={code} onChange={setCode} disabled={busy} />
        {error && <Note kind="bad" title="Nothing was changed">{error}</Note>}
        <div className="u-row"><Button kind="plain" onClick={onBack} disabled={busy}>Back</Button><Button type="submit" kind="danger" disabled={busy}>Make them the owner</Button></div>
      </Stack>
    </form>
  );
}
