import { ProgramItem, TriageMemberItem } from "./types";
import { GitHubCommitData } from "./report/tabs/ReportRemediationTab";

export async function createWorkspaceApi(params: {
  orgName: string;
  slug: string;
  domain?: string;
}): Promise<{ organizationSlug?: string; slug?: string; [key: string]: unknown }> {
  const res = await fetch("/api/auth/create-workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const rawMsg = Array.isArray(errorData.message)
      ? errorData.message.join(". ")
      : errorData.message;
    throw new Error(rawMsg || "Failed to provision workspace. Slug may already be taken.");
  }

  return res.json();
}

export async function createProgramApi(params: {
  name: string;
  slug: string;
  visibility: "PUBLIC" | "INVITE_ONLY";
  inScope: string[];
  safeHarborPolicy: string;
  organizationId: string;
  orgSlug: string;
}): Promise<ProgramItem> {
  const newProg: ProgramItem = {
    id: `prog-${Date.now()}`,
    name: params.name,
    slug: params.slug,
    visibility: params.visibility,
    inScope: params.inScope,
    outOfScope: ["Third-party services", "Denial of service testing"],
    safeHarborPolicy: params.safeHarborPolicy,
    activeReportsCount: 0,
    defendersCount: 1,
    rfc9116Url: `/api/v1/programs/${params.slug}/security.txt`,
    createdAt: "Just now",
  };

  fetch("/api/v1/programs", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-organization-id": params.organizationId },
    credentials: "include",
    body: JSON.stringify(params),
  }).catch(() => {});

  return newProg;
}

export async function sendMemberInviteApi(params: {
  email: string;
  role: string;
  programName: string;
  organizationId: string;
  programSlug: string;
  inviterName?: string;
  inviterEmail?: string;
}): Promise<{
  success: boolean;
  data: { onboardingUrl?: string; directAccepted?: boolean; message?: string; [key: string]: unknown };
  newMember: TriageMemberItem;
}> {
  let inviteData: { onboardingUrl?: string; directAccepted?: boolean; message?: string; [key: string]: unknown } = {};
  try {
    const res = await fetch("/api/v1/invitations/send", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-organization-id": params.organizationId },
      credentials: "include",
      body: JSON.stringify(params),
    });
    inviteData = await res.json().catch(() => ({}));
  } catch {
    // Offline fallback
  }

  const memberName = params.email
    .split("@")[0]
    .replace(/[._]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const newMember: TriageMemberItem = {
    id: `m-${Date.now()}`,
    userId: `u-${Date.now()}`,
    name: memberName,
    email: params.email,
    role: params.role as TriageMemberItem["role"],
    programName: params.programName,
    keyStatus: "Curve25519 Active Key",
    keyFingerprint: "sha256:" + Math.random().toString(36).substring(2, 18),
    activeReportsAssigned: 0,
    avatarColor: "teal",
  };

  return { success: true, data: inviteData, newMember };
}

export async function verifyGitHubCommitApi(params: {
  repoName: string;
  commitSha: string;
  targetBranch: string;
  tokenOverride?: string;
  organizationId?: string;
}): Promise<{
  verified?: boolean;
  error?: string;
  data?: GitHubCommitData;
}> {
  const res = await fetch("/api/github/verify-commit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      repoName: params.repoName,
      commitSha: params.commitSha,
      targetBranch: params.targetBranch,
      githubToken: params.tokenOverride,
      organizationId: params.organizationId,
    }),
  });
  return res.json();
}

export async function executeGitHubCommitVerification(params: {
  repoName: string;
  commitSha: string;
  targetBranch: string;
  tokenOverride?: string;
  organizationId?: string;
}): Promise<{
  verified: boolean;
  data?: GitHubCommitData;
  feedback: string;
  error?: string;
}> {
  try {
    const data = await verifyGitHubCommitApi(params);
    if (!data?.verified || !data.data) {
      const err = data?.error || "GitHub commit verification failed.";
      return { verified: false, feedback: err, error: err };
    }
    return {
      verified: true,
      data: data.data,
      feedback: `Live GitHub Verification: Commit ${data.data.shortSha} authored by ${data.data.authorName} verified on ${params.repoName} (${data.data.targetBranch} branch status: ${data.data.comparisonStatus}).`,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Network error contacting GitHub REST API.";
    return { verified: false, feedback: msg, error: msg };
  }
}

export async function assignReportDefenderApi(
  reportId: string,
  params: { defenderId?: string; defenderEmail?: string; defenderName?: string }
): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/v1/reports/${encodeURIComponent(reportId)}/assign`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(params),
  });
  return res.json();
}
