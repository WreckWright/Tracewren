import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { renderWithMantine } from "@/test-utils";
import { saveGithubConnection } from "../storage";
import {
  INITIAL_DISCUSSIONS,
  INITIAL_REPORTS,
  INITIAL_TRIAGE_MEMBERS,
  INITIAL_VERIFIED_COMMIT_DATA,
} from "../mock-data";
import { ReportDetailView } from "./ReportDetailView";
import { Phase1IntakeAuditTab } from "./tabs/Phase1IntakeAuditTab";
import { ReportActivityTab } from "./tabs/ReportActivityTab";
import { ReportDiscussionsTab } from "./tabs/ReportDiscussionsTab";
import { ReportEvidenceTab } from "./tabs/ReportEvidenceTab";
import { ReportOverviewTab } from "./tabs/ReportOverviewTab";
import { ReportRemediationTab } from "./tabs/ReportRemediationTab";

describe("ReportDetailView & all 6 report tabs DOM coverage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  const baseRemediationProps = {
    currentOrgId: "org-acme-cyber",
    remediationFeedback: "Commit verified",
    onClearRemediationFeedback: vi.fn(),
    remediationAttempt: 1,
    remediationState: "RETEST_PENDING" as const,
    deploymentEnv: "Production",
    onDeploymentEnvChange: vi.fn(),
    deployedVersion: "v0.8.4",
    onDeployedVersionChange: vi.fn(),
    deployedAt: "2026-12-01",
    onDeployedAtChange: vi.fn(),
    repoName: "acme/api",
    onRepoNameChange: vi.fn(),
    commitSha: "c4f92d8e01b7a2d3f4e5a6b7c8d9e0f1a2b3c4d5",
    onCommitShaChange: vi.fn(),
    targetBranch: "main",
    onTargetBranchChange: vi.fn(),
    verifyingCommit: false,
    commitVerified: true,
    verifiedCommitData: INITIAL_VERIFIED_COMMIT_DATA,
    commitError: "Check branch",
    onClearCommitError: vi.fn(),
    onVerifyGitHubCommit: vi.fn(),
    onRequestRetest: vi.fn(),
    onCancelProposedFix: vi.fn(),
    onRecordRetestPass: vi.fn(),
    onRecordRetestFail: vi.fn(),
    onProposeNewFix: vi.fn(),
  };

  it("covers all 6 individual tabs including every remediation state", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/github/commits")) {
        return new Response(
          JSON.stringify({
            ok: true,
            commits: [
              { sha: "1122334455667788", shortSha: "1122334", message: "Patch auth", fullMessage: "Patch auth", authorName: "Alice", authorEmail: "a@x.com", authorLogin: "alice", authorAvatar: null, committedAt: "2026-12-01", gpgVerified: true, gpgReason: "valid", htmlUrl: "" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/github/repos")) {
        return new Response(
          JSON.stringify({
            ok: true,
            repos: [{ fullName: "acme/api", name: "api", owner: "acme", ownerAvatar: null, isPrivate: false, defaultBranch: "main", updatedAt: "2026-12-01", description: "", htmlUrl: "" }],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/v1/organizations/")) {
        return new Response(
          JSON.stringify({
            connected: true,
            user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 1, totalPrivateRepos: 0, orgs: [] },
            selectedRepo: "acme/api",
            selectedBranch: "main",
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const t1 = renderWithMantine(<Phase1IntakeAuditTab showRawOpenPgpArmor={false} onToggleShowRawOpenPgpArmor={vi.fn()} />);
    t1.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    t1.unmount();
    const t1b = renderWithMantine(<Phase1IntakeAuditTab showRawOpenPgpArmor onToggleShowRawOpenPgpArmor={vi.fn()} />);
    t1b.unmount();

    const t2 = renderWithMantine(<ReportActivityTab report={INITIAL_REPORTS[0]} />);
    expect(t2.container.textContent).toContain(INITIAL_REPORTS[0].version);
    t2.unmount();

    const t3 = renderWithMantine(
      <ReportDiscussionsTab
        selectedReportId={INITIAL_REPORTS[0].id}
        reportDiscussions={INITIAL_DISCUSSIONS}
        discussionLane="RESEARCHER_ORG"
        onDiscussionLaneChange={vi.fn()}
        socketLatency={24}
        researcherTyping
        onSimulateResearcherReply={vi.fn()}
        newDiscussionText="Reply"
        onNewDiscussionTextChange={vi.fn()}
        onPostDiscussionMessage={vi.fn()}
      />,
    );
    const internalRadio = t3.container.querySelector<HTMLInputElement>('input[value="REVIEWER_INTERNAL"]');
    if (internalRadio) fireEvent.click(internalRadio);
    t3.container.querySelectorAll("input, textarea").forEach((el) => fireEvent.change(el, { target: { value: "New reply" } }));
    t3.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    t3.unmount();

    const t4 = renderWithMantine(<ReportEvidenceTab />);
    expect(t4.container.textContent).toMatch(/Evidence|request/i);
    t4.unmount();

    const t5 = renderWithMantine(<ReportOverviewTab report={INITIAL_REPORTS[0]} />);
    expect(t5.container.textContent).toContain(INITIAL_REPORTS[0].severity);
    t5.unmount();

    // First render with empty localStorage & non-demo orgId so fetchServerGithubConfig hydrates from server (lines 132-140)
    window.localStorage.clear();
    const onRepoHydrated = vi.fn();
    const tHydrate = renderWithMantine(
      <ReportRemediationTab
        {...baseRemediationProps}
        currentOrgId="org-real-1"
        remediationState="FIX_PROPOSED"
        onRepoNameChange={onRepoHydrated}
      />,
    );
    await waitFor(() => expect(onRepoHydrated).toHaveBeenCalledWith("acme/api"));
    tHydrate.unmount();

    // Seed saved GitHub connection so loadGithubConnection + onConnectionChange + onCommitSelectedDirectly + env/version/deployedAt inputs execute
    saveGithubConnection(
      {
        connected: true,
        user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 1, totalPrivateRepos: 0, orgs: [] },
        selectedRepo: "acme/api",
        selectedBranch: "main",
      },
      "org-acme-cyber",
    );

    for (const state of ["FIX_PROPOSED", "RETEST_PENDING", "VERIFIED_RESEARCHER", "ACCEPTED"] as const) {
      const t6 = renderWithMantine(<ReportRemediationTab {...baseRemediationProps} remediationState={state} />);
      if (state === "FIX_PROPOSED") {
        await waitFor(() => expect(t6.container.textContent).toContain("Patch auth"));
        // Change deployment env, version, deployedAt, and branch
        t6.container.querySelectorAll("input").forEach((inp) => {
          fireEvent.click(inp);
          fireEvent.change(inp, { target: { value: "v0.9.0" } });
        });
        document.querySelectorAll('[role="option"]').forEach((opt) => fireEvent.click(opt));
        // Click a commit in GitHubCommitPicker to invoke onCommitSelectedDirectly (lines 274-275)
        const commitRow = Array.from(t6.container.querySelectorAll<HTMLElement>("div")).find(
          (d) => d.textContent?.includes("Patch auth") && d.style.cursor === "pointer",
        );
        if (commitRow) fireEvent.click(commitRow);
      }
      t6.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
      t6.unmount();
    }
  });

  it("covers ReportDetailView across all tabs", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ ok: true, commits: [] }), { status: 200 }));
    for (const tab of ["overview", "intake", "cvss", "evidence", "remediation", "discussions", "activity"]) {
      const rv = renderWithMantine(
        <ReportDetailView
          activeReport={INITIAL_REPORTS[0]}
          reportsList={INITIAL_REPORTS}
          selectedReportId={INITIAL_REPORTS[0].id}
          onSelectReportId={vi.fn()}
          onBackToReports={vi.fn()}
          copiedId={tab === "overview"}
          onCopyReportId={vi.fn()}
          onOpenVerifiedModal={vi.fn()}
          onOpenCreateProgModal={vi.fn()}
          onOpenInviteMemberModal={vi.fn()}
          activeTab={tab}
          onTabChange={vi.fn()}
          reportDiscussions={INITIAL_DISCUSSIONS}
          discussionLane="RESEARCHER_ORG"
          onDiscussionLaneChange={vi.fn()}
          socketLatency={24}
          researcherTyping={false}
          onSimulateResearcherReply={vi.fn()}
          newDiscussionText=""
          onNewDiscussionTextChange={vi.fn()}
          onPostDiscussionMessage={vi.fn()}
          remediationProps={baseRemediationProps}
          showRawOpenPgpArmor={false}
          onToggleShowRawOpenPgpArmor={vi.fn()}
          triageMembers={INITIAL_TRIAGE_MEMBERS}
          isOrgOwner
          onAssignDefender={vi.fn()}
        />,
      );
      if (tab === "overview") {
        rv.container.querySelectorAll("input").forEach((inp) => fireEvent.click(inp));
        document.querySelectorAll('[role="option"]').forEach((opt) => fireEvent.click(opt));
      }
      rv.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
      rv.unmount();
    }
  });
});
