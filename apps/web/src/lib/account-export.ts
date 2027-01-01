import { decryptArmoredOpenPgpText, isArmoredPgpMessage } from "./openpgp-v6";
import { exportAccountData, exportMessagesPage, exportReportsPage, type AccountExportPayload, type ExportPage } from "./security-api";

export interface AccountExportFile extends AccountExportPayload {
  /** Reports sent while signed in, with their conversations. */
  reports: unknown[];
  /** Messages written as a team member. */
  messagesYouWrote: unknown[];
}

async function allPages(load: (after: string | null) => Promise<ExportPage>): Promise<unknown[]> {
  const items: unknown[] = [];
  let after: string | null = null;
  do {
    const page: ExportPage = await load(after);
    items.push(...page.items);
    after = page.next;
  } while (after);
  return items;
}

/** Everything the export holds, still sealed. Any page that fails stops it: a file that misses something must not look complete. */
export async function collectAccountExport(): Promise<AccountExportFile> {
  const account = await exportAccountData();
  const reports = await allPages(exportReportsPage);
  const messagesYouWrote: unknown[] = [];
  for (const m of account.memberships.filter((x) => x.status === "ACTIVE")) {
    messagesYouWrote.push(...(await allPages((after) => exportMessagesPage(m.organizationId, after))));
  }
  return { ...account, reports, messagesYouWrote };
}

/** Opens every sealed text that the given key can read, on this device. The others stay sealed and are counted. */
export async function openSealedTexts<T>(data: T, unlockedKey: string): Promise<{ data: T; stillSealed: number }> {
  let stillSealed = 0;
  const open = async (value: unknown): Promise<unknown> => {
    if (typeof value === "string") {
      if (!isArmoredPgpMessage(value)) return value;
      return decryptArmoredOpenPgpText({ armoredMessage: value, privateKeyArmored: unlockedKey, passphrase: "" }).catch(() => {
        stillSealed += 1;
        return value;
      });
    }
    if (Array.isArray(value)) {
      const out: unknown[] = [];
      for (const v of value) out.push(await open(v));
      return out;
    }
    if (value && typeof value === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) out[k] = await open(v);
      return out;
    }
    return value;
  };
  return { data: (await open(data)) as T, stillSealed };
}
