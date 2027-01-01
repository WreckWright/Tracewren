import { readApiError, verifyStepUp } from "./api-client";

export interface RecoveryCodeStatus { total: number; remaining: number }
export interface SignedInDevice { id: string; userAgent: string | null; ipAddress: string | null; createdAt: string; expiresAt: string; current: boolean }
export interface PendingConsentStatus { required: boolean; pending: { terms: string | null; privacy: string | null } }
export interface AccountExportPayload {
  schema: string;
  exportedAt: string;
  account: { id: string; email: string; fullName: string | null; mfaEnabled: boolean; createdAt: string; updatedAt: string };
  consents: Array<{ document: string; version: string; textSha256: string; acceptedAt: string }>;
  keys: Array<{ fingerprint: string; keyType: string; publicKeyArmor: string; isActive: boolean; createdAt: string; revokedAt: string | null }>;
  sessions: Array<{ id: string; userAgent: string | null; ipAddress: string | null; createdAt: string; expiresAt: string }>;
  memberships: Array<{ organizationId: string; role: string; status: string; createdAt: string }>;
}

async function call<T>(method: string, path: string, fallback: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/auth/${path}`, { method, credentials: "include", ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  if (!res.ok) throw new Error(await readApiError(res, fallback));
  return (await res.json().catch(() => ({}))) as T;
}

export const recoveryCodeStatus = () => call<RecoveryCodeStatus>("GET", "recovery-codes", "Your recovery codes could not be checked");

/** Replaces every earlier code. Needs a fresh authenticator code. */
export async function createRecoveryCodes(totpCode: string): Promise<string[]> {
  await verifyStepUp(totpCode);
  return (await call<{ codes: string[] }>("POST", "recovery-codes", "The recovery codes were not made", {})).codes;
}

export const enrollAuthenticator = (totpSecret: string, totpCode: string) => call<unknown>("POST", "enroll-totp", "Two-step sign-in was not turned on", { totpSecret, totpCode });

/** Moves to a new app with a recovery code, and returns the fresh set that replaces the old codes. */
export const replaceAuthenticator = async (p: { password: string; recoveryCode: string; totpSecret: string; totpCode: string }) =>
  (await call<{ codes: string[] }>("POST", "mfa/replace", "The authenticator was not replaced", p)).codes;

export const listDevices = () => call<SignedInDevice[]>("GET", "sessions", "Your devices could not be listed");
export const endDevice = (id: string) => call<unknown>("DELETE", `sessions/${encodeURIComponent(id)}`, "That device was not signed out");
export const endOtherDevices = () => call<{ ended: number }>("DELETE", "sessions/others", "The other devices were not signed out");

export const getConsentStatus = () => call<PendingConsentStatus>("GET", "consent", "Your legal consent status could not be checked");
export const acceptCurrentConsent = (body: { acceptedTermsVersion?: string; acceptedPrivacyVersion?: string }) =>
  call<{ accepted: Array<{ document: string; version: string }> }>("POST", "consent", "Your acceptance could not be recorded", body);
export const exportAccountData = () => call<AccountExportPayload>("GET", "account/export", "Your account data could not be exported");
export interface ExportPage { items: unknown[]; next: string | null }
const page = (after: string | null) => (after ? `&after=${encodeURIComponent(after)}` : "");
export const exportReportsPage = (after: string | null) => call<ExportPage>("GET", `account/export/reports?${page(after).slice(1)}`, "Your reports could not be exported");
export const exportMessagesPage = (organizationId: string, after: string | null) =>
  call<ExportPage>("GET", `account/export/messages?organizationId=${encodeURIComponent(organizationId)}${page(after)}`, "Your messages could not be exported");

/** A workspace this person owns alone, and what it needs before they can leave. */
export interface OwnedWorkspace { organizationId: string; name: string; next: "HAND_OVER" | "DECIDE_REPORTS" | "CLOSES"; openReports: number }
export const listOwnedWorkspaces = () => call<OwnedWorkspace[]>("GET", "account/owned-workspaces", "Your workspaces could not be checked");
export const deleteAccount = (body: { password: string; totpCode?: string; confirmation: "DELETE"; closeWorkspaces?: string[] }) =>
  call<{ deleted: true; mode: "hard_deleted" | "anonymized" }>("POST", "account/delete", "Your account could not be deleted", body);

const BROWSERS: Array<[RegExp, string]> = [[/Edg\//, "Edge"], [/OPR\//, "Opera"], [/Firefox\//, "Firefox"], [/Chrome\//, "Chrome"], [/Safari\//, "Safari"]];
const SYSTEMS: Array<[RegExp, string]> = [[/iPhone|iPad/, "iPhone or iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/Mac OS X/, "Mac"], [/Linux|X11/, "Linux"]];

/** "Firefox on Linux", as far as the browser says so itself. */
export function deviceName(userAgent: string | null): string {
  const find = (list: Array<[RegExp, string]>) => list.find(([re]) => re.test(userAgent ?? ""))?.[1];
  const browser = find(BROWSERS), system = find(SYSTEMS);
  return browser && system ? `${browser} on ${system}` : browser ?? system ?? "Unknown device";
}
