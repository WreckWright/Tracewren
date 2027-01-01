"use client";

import { useState } from "react";
import { Checkbox, Stack } from "@mantine/core";
import { Note } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { KeySessionProvider, useKeySession, useOpenKey } from "@/components/workspace/key-session";
import { UnlockForm } from "@/components/workspace/shell/UnlockDialog";
import { collectAccountExport, openSealedTexts } from "@/lib/account-export";
import { downloadTextFile } from "@/lib/settings-api";

const FILE = "wreckwren-account-export.json";

function Export({ email, userId }: { email: string; userId: string }) {
  const key = useKeySession();
  const [readable, setReadable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ readable: boolean; stillSealed: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const sealed = await collectAccountExport();
      const result = readable ? await key.withKey((k) => openSealedTexts(sealed, k)) : { data: sealed, stillSealed: 0 };
      downloadTextFile(FILE, JSON.stringify(result.data, null, 2));
      setDone({ readable, stillSealed: result.stillSealed });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your account data could not be exported.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack gap="xs">
      <h3 style={{ margin: 0, fontSize: "var(--type-h3)" }}>Export your account data</h3>
      <p style={{ margin: 0, color: "var(--ink-2)" }}>
        Download a JSON copy of your profile ({email}), legal consents, public keys, signed-in devices and workspaces, the reports you sent while signed in with their conversations, and the messages you wrote in your workspaces. Attached files are listed by name. Open a report to download them.
      </p>
      <Checkbox label="Make my reports and messages readable in the file" description="They are opened on this device with your key. Anyone who gets the file can read them." checked={readable} disabled={busy} onChange={(e) => setReadable(e.currentTarget.checked)} />
      {readable && !key.unlocked && <div style={{ maxWidth: 400 }}><UnlockForm userId={userId} /></div>}
      <div>
        <Button kind="quiet" disabled={busy || (readable && !key.unlocked)} onClick={() => void download()}>{busy ? "Preparing export..." : "Download JSON export"}</Button>
      </div>
      {done && (
        <Note kind="ok" title="Export downloaded">
          {FILE} has been saved to your device.
          {!done.readable && " Reports and messages in it are still sealed to your key."}
          {done.stillSealed > 0 && ` ${done.stillSealed === 1 ? "One text is" : `${done.stillSealed} texts are`} not sealed to the key you opened, and stayed sealed.`}
        </Note>
      )}
      {error && <Note kind="bad" title="Export failed">{error}</Note>}
    </Stack>
  );
}

/** GDPR Art. 15 / 20. A researcher's settings have no open key around them, so this brings its own. */
export function AccountExport(props: { email: string; userId: string }) {
  return useOpenKey() ? <Export {...props} /> : <KeySessionProvider><Export {...props} /></KeySessionProvider>;
}
