import type {
  Membership,
  ProgramItem,
  TriageMemberItem,
  ViewMode,
} from "@/components/workspace/types";

const VALID_VIEW_MODES: readonly ViewMode[] = [
  "dashboard",
  "workspaces",
  "programs",
  "reports",
  "cvss-calculator",
  "triage-members",
  "discussions",
  "report",
];

export function generateSlugFromName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function resolveInitialOrgId(
  serverMemberships: Membership[],
  userId?: string,
  search?: string,
): string | null {
  if (serverMemberships.length === 0) return null;
  const urlParams = search ? new URLSearchParams(search) : null;
  const paramOrg = urlParams?.get("orgId") || urlParams?.get("org");
  const paramSlug = urlParams?.get("orgSlug");
  const savedOrgId =
    typeof window !== "undefined" && userId
      ? localStorage.getItem(`bbt_active_org_${userId}`)
      : null;

  const matched =
    (paramOrg && serverMemberships.find((m) => m.organizationId === paramOrg)) ||
    (paramSlug && serverMemberships.find((m) => m.organizationSlug === paramSlug)) ||
    (savedOrgId && serverMemberships.find((m) => m.organizationId === savedOrgId));

  return matched ? matched.organizationId : serverMemberships[0].organizationId;
}

export function parseWorkspaceUrlParams(search: string): {
  viewMode?: ViewMode;
  reportId?: string;
  tab?: string;
  openMasterKey?: boolean;
} {
  const p = new URLSearchParams(search);
  const v = p.get("view") as ViewMode | null;
  const viewMode = v && VALID_VIEW_MODES.includes(v) ? v : undefined;
  const reportId = p.get("report") || undefined;
  const tab = p.get("tab") || undefined;
  const openMasterKey = p.get("modal") === "master-key";
  return { viewMode, reportId, tab, openMasterKey };
}

export function mergeServerPrograms(
  prev: ProgramItem[],
  serverProgs: ProgramItem[],
  currentOrgId: string,
): ProgramItem[] {
  if (currentOrgId !== "org-acme-cyber" && serverProgs.length > 0) {
    return serverProgs;
  }
  const existing = new Set(prev.map((p) => p.slug));
  const additions = serverProgs.filter((sp) => !existing.has(sp.slug));
  return additions.length === 0 ? prev : [...prev, ...additions];
}

export function mergeServerMembers(
  prev: TriageMemberItem[],
  serverDefs: TriageMemberItem[],
  currentOrgId: string,
): TriageMemberItem[] {
  if (currentOrgId !== "org-acme-cyber" && serverDefs.length > 0) {
    return serverDefs;
  }
  const existing = new Set(prev.map((m) => m.email.toLowerCase()));
  const additions = serverDefs.filter((d) => !existing.has(d.email.toLowerCase()));
  return additions.length === 0 ? prev : [...prev, ...additions];
}
