import {
  ProgramItem,
  ReportItem,
  TriageMemberItem,
  DiscussionMessageItem,
} from "./types";

import { GithubConnectionState } from "./github/types";

export const STORAGE_KEYS = {
  PROGRAMS: "bbt_programs",
  REPORTS: "bbt_reports",
  TRIAGE_MEMBERS: "bbt_triage_members",
  DISCUSSIONS: "bbt_discussions",
  GITHUB_CONNECTION: "bbt_github_connection",
} as const;

export function getTenantStorageKey(baseKey: string, orgId?: string | null): string {
  const sanitizedOrg = (orgId || "org-acme-cyber").trim().replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${baseKey}_${sanitizedOrg}`;
}

export function loadSavedPrograms(orgId?: string | null): ProgramItem[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    // Purge legacy non-tenanted global key if present to prevent cross-tenant contamination
    if (localStorage.getItem("bbt_programs_list")) {
      localStorage.removeItem("bbt_programs_list");
    }

    const key = getTenantStorageKey(STORAGE_KEYS.PROGRAMS, orgId);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Return empty array on parse error (no mock data fallback)
  }
  return [];
}

export function savePrograms(items: ProgramItem[], orgId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.PROGRAMS, orgId);
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedReports(orgId?: string | null): ReportItem[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.REPORTS, orgId);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Return empty array on parse error (no mock data fallback)
  }
  return [];
}

export function saveReports(items: ReportItem[], orgId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.REPORTS, orgId);
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedMembers(orgId?: string | null): TriageMemberItem[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.TRIAGE_MEMBERS, orgId);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Return empty array on parse error (no mock data fallback)
  }
  return [];
}

export function saveMembers(items: TriageMemberItem[], orgId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.TRIAGE_MEMBERS, orgId);
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedDiscussions(orgId?: string | null): DiscussionMessageItem[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.DISCUSSIONS, orgId);
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const seen = new Set<string>();
        const deduped: DiscussionMessageItem[] = [];
        for (const item of parsed) {
          if (item && item.id && !seen.has(item.id)) {
            seen.add(item.id);
            deduped.push(item);
          }
        }
        return deduped;
      }
    }
  } catch {
    // Return empty array on parse error (no mock data fallback)
  }
  return [];
}

export function saveDiscussions(items: DiscussionMessageItem[], orgId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.DISCUSSIONS, orgId);
    const seen = new Set<string>();
    const deduped: DiscussionMessageItem[] = [];
    for (const item of items) {
      if (item && item.id && !seen.has(item.id)) {
        seen.add(item.id);
        deduped.push(item);
      }
    }
    localStorage.setItem(key, JSON.stringify(deduped));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchServerPrograms(
  orgId?: string | null,
  orgSlug?: string | null
): Promise<ProgramItem[]> {
  try {
    const params = new URLSearchParams();
    if (orgId && orgId.trim()) params.set("orgId", orgId.trim());
    if (orgSlug && orgSlug.trim()) params.set("orgSlug", orgSlug.trim());
    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await fetch(`/api/v1/programs${query}`, { credentials: "include", headers: orgId ? { "x-organization-id": orgId } : undefined });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data.map((d: Record<string, unknown>) => ({
          id: (d.id as string) || `prog-${String(d.slug)}`,
          name: (d.name as string) || String(d.slug),
          slug: String(d.slug),
          visibility: d.visibility === "INVITE_ONLY" ? "INVITE_ONLY" : "PUBLIC",
          inScope:
            Array.isArray(d.inScope) && d.inScope.length > 0
              ? (d.inScope as string[])
              : [`https://${String(d.slug)}.caulvyn.com/*`, `api.${String(d.slug)}.caulvyn.com`],
          outOfScope: ["Third-party integrations", "Denial of service testing"],
          safeHarborPolicy: (d.policyMarkdown as string) || "Standard safe harbor terms applied.",
          activeReportsCount: Number(d.activeReportsCount) || 0,
          defendersCount: Number(d.defendersCount) || 1,
          rfc9116Url: `/api/v1/programs/${String(d.slug)}/security.txt`,
          createdAt: d.createdAt ? new Date(String(d.createdAt)).toLocaleDateString() : "Active",
        }));
      }
    }
  } catch {
    // Fallback if network offline
  }
  return [];
}

export async function fetchServerDefenders(
  orgId?: string | null,
  orgSlug?: string | null
): Promise<TriageMemberItem[]> {
  try {
    const params = new URLSearchParams();
    if (orgId && orgId.trim()) params.set("orgId", orgId.trim());
    if (orgSlug && orgSlug.trim()) params.set("orgSlug", orgSlug.trim());
    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await fetch(`/api/v1/defenders${query}`, { credentials: "include", headers: orgId ? { "x-organization-id": orgId } : undefined });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch {
    // Fallback if offline
  }
  return [];
}

export async function fetchServerReports(
  orgId?: string | null,
  orgSlug?: string | null
): Promise<ReportItem[]> {
  try {
    const params = new URLSearchParams();
    if (orgId && orgId.trim()) params.set("orgId", orgId.trim());
    if (orgSlug && orgSlug.trim()) params.set("orgSlug", orgSlug.trim());
    const query = params.toString() ? `?${params.toString()}` : "";
    const res = await fetch(`/api/v1/reports${query}`, { credentials: "include", headers: orgId ? { "x-organization-id": orgId } : undefined });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch {
    // Fallback if offline
  }
  return [];
}

export async function createReportOnServer(reportData: {
  organizationId?: string | null;
  orgSlug?: string | null;
  programSlug?: string;
  title: string;
  summary: string;
  severity: string;
  cvss: number;
  targetAsset?: string;
  reporter?: string;
}): Promise<ReportItem | null> {
  try {
    const res = await fetch("/api/v1/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(reportData.organizationId ? { "x-organization-id": reportData.organizationId } : {}) },
      credentials: "include",
      body: JSON.stringify(reportData),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data?.report) {
        return data.report;
      }
    }
  } catch {
    // Fallback if offline
  }
  return null;
}

export function loadGithubConnection(orgId?: string | null): GithubConnectionState | null {
  if (typeof window === "undefined") return null;
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.GITHUB_CONNECTION, orgId);
    const raw = localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

export function saveGithubConnection(conn: GithubConnectionState | null, orgId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = getTenantStorageKey(STORAGE_KEYS.GITHUB_CONNECTION, orgId);
    if (!conn) {
      localStorage.removeItem(key);
    } else {
      // Never persist raw GitHub Personal Access Tokens into localStorage
      const { token: _redactedToken, ...safeConn } = conn;
      localStorage.setItem(key, JSON.stringify({ ...safeConn, token: "" }));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function syncServerTenantState(
  orgId: string | null | undefined,
  orgSlug: string | null | undefined,
  callbacks: {
    onPrograms?: (programs: ProgramItem[]) => void;
    onDefenders?: (defenders: TriageMemberItem[]) => void;
    onReports?: (reports: ReportItem[]) => void;
    onGithubConfig?: (config: GithubConnectionState | null) => void;
  }
): void {
  fetchServerPrograms(orgId, orgSlug).then((progs) => {
    if (progs && progs.length > 0 && callbacks.onPrograms) callbacks.onPrograms(progs);
  });
  fetchServerDefenders(orgId, orgSlug).then((defs) => {
    if (defs && defs.length > 0 && callbacks.onDefenders) callbacks.onDefenders(defs);
  });
  fetchServerReports(orgId, orgSlug).then((reps) => {
    if (reps && reps.length > 0 && callbacks.onReports) callbacks.onReports(reps);
  });
  if (callbacks.onGithubConfig && orgId && orgId !== "org-acme-cyber") {
    fetchServerGithubConfig(orgId).then((cfg) => {
      if (cfg && callbacks.onGithubConfig) callbacks.onGithubConfig(cfg);
    });
  }
}

export async function fetchServerDiscussions(
  reportId: string
): Promise<DiscussionMessageItem[]> {
  try {
    const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/discussions`, { credentials: "include" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch {
    // Offline fallback
  }
  return [];
}

export async function fetchDiscussionEncryptionTargets(reportId: string, organizationId: string): Promise<{
  programId: string;
  guestPublicKey: string | null;
}> {
  const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}`, {
    credentials: "include",
    headers: { "x-organization-id": organizationId },
  });
  if (!res.ok) throw new Error(`Could not load report encryption targets (${res.status}).`);
  const report = await res.json() as { programId?: unknown; guestPublicKey?: unknown };
  if (typeof report.programId !== "string") throw new Error("Report has no program encryption scope.");
  return {
    programId: report.programId,
    guestPublicKey: typeof report.guestPublicKey === "string" ? report.guestPublicKey : null,
  };
}

export async function postServerDiscussion(
  reportId: string,
  msg: Partial<DiscussionMessageItem> & { recipientSetVersion?: number }
): Promise<DiscussionMessageItem> {
    const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/discussions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(msg),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && data?.message) {
        return data.message;
      }
    }
    throw new Error(`Discussion message was not saved (${res.status}).`);
}

export async function fetchServerRemediation(reportId: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/remediation`, { credentials: "include" });
    if (res.ok) {
      return (await res.json()) as Record<string, unknown>;
    }
  } catch {
    // Offline fallback
  }
  return null;
}

export async function postServerRemediation(
  reportId: string,
  data: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/remediation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  const json = (await res.json().catch(() => null)) as { remediation?: Record<string, unknown>; message?: unknown } | null;
  if (!res.ok || !json?.remediation) {
    // Surface the server's FR-6.1 reason (wrong state, missing environment, ...) instead of a generic failure.
    const message = Array.isArray(json?.message) ? json?.message.join(" ") : json?.message;
    throw new Error(typeof message === "string" && message ? message : `The remediation record was not saved (HTTP ${res.status}).`);
  }
  return json.remediation;
}

/** The report's authoritative lifecycle state and version (GET /api/v1/reports/:id). */
export async function fetchServerReportState(reportId: string): Promise<{ state: string; stateVersion: number } | null> {
  try {
    const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}`, { credentials: "include" });
    if (!res.ok) return null;
    const body = (await res.json()) as { state?: unknown; stateVersion?: unknown };
    return typeof body.state === "string" && typeof body.stateVersion === "number"
      ? { state: body.state, stateVersion: body.stateVersion }
      : null;
  } catch {
    return null;
  }
}

export async function transitionServerReportState(
  reportId: string,
  targetState: string,
  extra: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const endpoint = `/api/v1/reports/${encodeURIComponent(reportId)}`;
  const currentResponse = await fetch(endpoint, { credentials: "include" });
  const current = await currentResponse.json().catch(() => null);
  if (!currentResponse.ok || !Number.isInteger(current?.stateVersion)) {
    throw new Error(current?.message || "Could not read the current report state version.");
  }
  const response = await fetch(`${endpoint}/state`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetState, expectedStateVersion: current.stateVersion, ...extra }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.message || `Report state transition failed (HTTP ${response.status}).`);
  }
  return result as Record<string, unknown>;
}

export async function revokeServerDefender(defenderId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/v1/defenders/${encodeURIComponent(defenderId)}`, {
      method: "DELETE",
      credentials: "include",
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function patchServerCvss(
  reportId: string,
  score: number,
  vector: string
): Promise<boolean> {
  try {
    const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/cvss`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ cvssScore: score, cvssVector: vector }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchServerGithubConfig(
  orgId?: string | null
): Promise<GithubConnectionState | null> {
  if (!orgId || orgId === "org-acme-cyber") return null;
  try {
    const res = await fetch(`/api/v1/organizations/${encodeURIComponent(orgId)}/github`, { credentials: "include", headers: { "x-organization-id": orgId } });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data === "object") {
        return data;
      }
    }
  } catch {
    // Offline fallback
  }
  return null;
}

export async function saveServerGithubConfig(
  orgId: string | null | undefined,
  config: GithubConnectionState | null
): Promise<boolean> {
  if (!orgId || orgId === "org-acme-cyber") return false;
  try {
    const res = await fetch(`/api/v1/organizations/${encodeURIComponent(orgId)}/github`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-organization-id": orgId },
      body: JSON.stringify(config),
    });
    return res.ok;
  } catch {
    return false;
  }
}
