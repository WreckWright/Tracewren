import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { renderWithMantine } from "@/test-utils";
import { INITIAL_DISCUSSIONS, INITIAL_PROGRAMS, INITIAL_REPORTS, INITIAL_TRIAGE_MEMBERS } from "../mock-data";
import * as Icons from "../icons";
import { ConfigureGithubModal } from "./ConfigureGithubModal";
import { CreateProgramModal } from "./CreateProgramModal";
import { CreateWorkspaceModal } from "./CreateWorkspaceModal";
import { IngestReportModal } from "./IngestReportModal";
import { InviteMemberModal } from "./InviteMemberModal";
import { MasterRecoveryKeyModal } from "./MasterRecoveryKeyModal";
import { RecordInternalVerificationModal } from "./RecordInternalVerificationModal";
import { RevokeMemberModal } from "./RevokeMemberModal";
import { WorkspaceModalsContainer } from "./WorkspaceModalsContainer";
import { WorkspaceSearchModal } from "./WorkspaceSearchModal";
import { ConnectGithubModal } from "../github/ConnectGithubModal";
import { GitHubCommitPicker } from "../github/GitHubCommitPicker";

describe("Workspace modals, GitHub components & icons DOM coverage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("renders every SVG icon exported from icons.tsx", () => {
    const iconEntries = Object.entries(Icons).filter(([, v]) => typeof v === "function");
    const r = renderWithMantine(
      <div>
        {iconEntries.map(([name, Comp]) => {
          const IconComp = Comp as React.FC<{ size?: number; color?: string }>;
          return <IconComp key={name} size={18} color="#16654C" />;
        })}
      </div>,
    );
    expect(r.container.querySelectorAll("svg").length).toBe(iconEntries.length);
    r.unmount();
  });

  it("covers ConfigureGithubModal, CreateProgramModal, CreateWorkspaceModal, IngestReportModal, InviteMemberModal, MasterRecoveryKeyModal, RecordInternalVerificationModal, RevokeMemberModal", () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    const onClose = vi.fn();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());

    // 1. ConfigureGithubModal
    const onSaveConfig = vi.fn();
    const m1 = renderWithMantine(
      <ConfigureGithubModal
        opened
        onClose={onClose}
        currentConfig={{ defaultRepo: "acme/api", defaultBranch: "main", githubToken: "tok", autoVerify: true }}
        onSaveConfig={onSaveConfig}
      />,
    );
    document.querySelectorAll("input").forEach((el) => fireEvent.change(el, { target: { value: "acme-new" } }));
    document.querySelectorAll("form").forEach((f) => fireEvent.submit(f));
    m1.unmount();

    // 2. CreateProgramModal
    const m2 = renderWithMantine(
      <CreateProgramModal
        opened
        onClose={onClose}
        onSubmit={onSubmit}
        newProgName="Web App"
        onNewProgNameChange={vi.fn()}
        newProgSlug="web-app"
        onNewProgSlugChange={vi.fn()}
        newProgVisibility="PUBLIC"
        onNewProgVisibilityChange={vi.fn()}
        newProgScope="https://web.acme.com"
        onNewProgScopeChange={vi.fn()}
      />,
    );
    document.querySelectorAll("input, textarea").forEach((el) => {
      fireEvent.click(el);
      fireEvent.change(el, { target: { value: "updated" } });
    });
    document.querySelectorAll('[role="option"]').forEach((opt) => fireEvent.click(opt));
    document.querySelectorAll("form").forEach((f) => fireEvent.submit(f));
    m2.unmount();

    // 3. CreateWorkspaceModal
    const m3 = renderWithMantine(
      <CreateWorkspaceModal
        opened
        onClose={onClose}
        onSubmit={onSubmit}
        createError="Slug taken"
        newOrgName="Acme"
        onNewOrgNameChange={vi.fn()}
        newSlug="acme"
        onNewSlugChange={vi.fn()}
        newDomain="acme.com"
        onNewDomainChange={vi.fn()}
        creating={false}
      />,
    );
    document.querySelectorAll("input").forEach((el) => fireEvent.change(el, { target: { value: "acme-2" } }));
    document.querySelectorAll("form").forEach((f) => fireEvent.submit(f));
    m3.unmount();

    // 4. IngestReportModal
    const m4 = renderWithMantine(
      <IngestReportModal
        opened
        onClose={onClose}
        onSubmit={onSubmit}
        programsList={INITIAL_PROGRAMS}
        intakeProgramSlug={INITIAL_PROGRAMS[0].slug}
        onIntakeProgramSlugChange={vi.fn()}
        intakeTargetAsset="api.acme.com"
        onIntakeTargetAssetChange={vi.fn()}
        intakeTitle="IDOR"
        onIntakeTitleChange={vi.fn()}
        intakeSummary="PoC steps"
        onIntakeSummaryChange={vi.fn()}
        intakeSeverity="Critical"
        onIntakeSeverityChange={vi.fn()}
        intakeCvss={9.8}
        intakeSubmitting={false}
      />,
    );
    document.querySelectorAll("input, textarea").forEach((el) => {
      fireEvent.click(el);
      fireEvent.change(el, { target: { value: "test" } });
    });
    document.querySelectorAll('[role="option"]').forEach((opt) => fireEvent.click(opt));
    document.querySelectorAll("form").forEach((f) => fireEvent.submit(f));
    m4.unmount();

    // 5. InviteMemberModal (form state + lastInviteResult state)
    const m5 = renderWithMantine(
      <InviteMemberModal
        opened
        onClose={onClose}
        onSubmit={onSubmit}
        newMemberEmail="dev@acme.com"
        onNewMemberEmailChange={vi.fn()}
        newMemberRole="TRIAGER"
        onNewMemberRoleChange={vi.fn()}
        newMemberProgram={INITIAL_PROGRAMS[0].name}
        onNewMemberProgramChange={vi.fn()}
        programsList={INITIAL_PROGRAMS}
        sending={false}
        lastInviteResult={null}
        onClearLastInviteResult={vi.fn()}
      />,
    );
    document.querySelectorAll("input").forEach((el) => {
      fireEvent.click(el);
      fireEvent.change(el, { target: { value: "newdev@acme.com" } });
    });
    document.querySelectorAll('[role="option"]').forEach((opt) => fireEvent.click(opt));
    document.querySelectorAll("form").forEach((f) => fireEvent.submit(f));
    m5.unmount();

    const m5b = renderWithMantine(
      <InviteMemberModal
        opened
        onClose={onClose}
        onSubmit={onSubmit}
        newMemberEmail="dev@acme.com"
        onNewMemberEmailChange={vi.fn()}
        newMemberRole="TRIAGER"
        onNewMemberRoleChange={vi.fn()}
        newMemberProgram={INITIAL_PROGRAMS[0].name}
        onNewMemberProgramChange={vi.fn()}
        programsList={INITIAL_PROGRAMS}
        lastInviteResult={{
          recipient: "dev@acme.com",
          programName: INITIAL_PROGRAMS[0].name,
          role: "TRIAGER",
          onboardingUrl: "http://localhost:3000/onboarding?token=abc",
          directAccepted: false,
          message: "Invited!",
        }}
        onClearLastInviteResult={vi.fn()}
      />,
    );
    document.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    m5b.unmount();

    // 6. MasterRecoveryKeyModal
    const m6 = renderWithMantine(
      <MasterRecoveryKeyModal
        opened
        onClose={onClose}
        activeOrg={{
          organizationId: "org-1",
          organizationName: "Acme",
          organizationSlug: "acme",
          role: "ORG_OWNER",
          domain: "acme.com",
          domainVerified: true,
        }}
      />,
    );
    document.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    m6.unmount();

    // 7. RecordInternalVerificationModal
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const m7 = renderWithMantine(
      <RecordInternalVerificationModal
        opened
        onClose={onClose}
        reportTitle="IDOR"
        reportId="REP-01"
        onConfirm={onConfirm}
      />,
    );
    document.querySelectorAll("input, textarea").forEach((el) => {
      fireEvent.click(el);
      fireEvent.change(el, { target: { value: "Verified OK" } });
    });
    document.querySelectorAll('[role="option"]').forEach((opt) => fireEvent.click(opt));
    document.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    m7.unmount();

    // 8. RevokeMemberModal
    const onConfirmRemove = vi.fn();
    const m8 = renderWithMantine(
      <RevokeMemberModal
        removeMemberTarget={INITIAL_TRIAGE_MEMBERS[1]}
        onClose={onClose}
        onConfirmRemove={onConfirmRemove}
        removingMember={false}
      />,
    );
    document.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    m8.unmount();
  });

  it("covers WorkspaceModalsContainer & WorkspaceSearchModal", async () => {
    const c = renderWithMantine(
      <WorkspaceModalsContainer
        modalOpen={false}
        onCloseWorkspaceModal={vi.fn()}
        handleCreateWorkspace={vi.fn()}
        createError={null}
        newOrgName=""
        onNewOrgNameChange={vi.fn()}
        newSlug=""
        onNewSlugChange={vi.fn()}
        newDomain=""
        onNewDomainChange={vi.fn()}
        creating={false}
        createProgOpen={false}
        onCloseCreateProg={vi.fn()}
        handleCreateProgram={vi.fn()}
        newProgName=""
        onNewProgNameChange={vi.fn()}
        newProgSlug=""
        onNewProgSlugChange={vi.fn()}
        newProgVisibility="PUBLIC"
        onNewProgVisibilityChange={vi.fn()}
        newProgScope=""
        onNewProgScopeChange={vi.fn()}
        inviteMemberOpen={false}
        onCloseInviteMember={vi.fn()}
        handleInviteMember={vi.fn()}
        newMemberEmail=""
        onNewMemberEmailChange={vi.fn()}
        newMemberRole="TRIAGER"
        onNewMemberRoleChange={vi.fn()}
        newMemberProgram=""
        onNewMemberProgramChange={vi.fn()}
        programsList={INITIAL_PROGRAMS}
        sendingInvite={false}
        verifiedModalOpen={false}
        onCloseVerifiedModal={vi.fn()}
        removeMemberTarget={null}
        onCloseRevokeMember={vi.fn()}
        handleConfirmRemoveMember={vi.fn()}
        removingMember={false}
        intakeModalOpen={false}
        onCloseIntakeModal={vi.fn()}
        handleIngestReport={vi.fn()}
        intakeProgramSlug=""
        onIntakeProgramSlugChange={vi.fn()}
        intakeTargetAsset=""
        onIntakeTargetAssetChange={vi.fn()}
        intakeTitle=""
        onIntakeTitleChange={vi.fn()}
        intakeSummary=""
        onIntakeSummaryChange={vi.fn()}
        intakeSeverity="Medium"
        onIntakeSeverityChange={vi.fn()}
        intakeCvss={6.5}
        intakeSubmitting={false}
        masterKeyModalOpen={false}
        onCloseMasterKeyModal={vi.fn()}
      />,
    );
    c.unmount();

    const onClose = vi.fn();
    const sm = renderWithMantine(
      <WorkspaceSearchModal
        opened={false}
        onClose={onClose}
        reportsList={INITIAL_REPORTS}
        programsList={INITIAL_PROGRAMS}
        discussions={INITIAL_DISCUSSIONS}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        onNavigateView={vi.fn()}
        onSelectReport={vi.fn()}
        onSelectProgram={vi.fn()}
      />,
    );
    // Toggle opened false -> true to trigger reset microtask (lines 155-157)
    sm.rerender(
      <WorkspaceSearchModal
        opened
        onClose={onClose}
        reportsList={INITIAL_REPORTS}
        programsList={INITIAL_PROGRAMS}
        discussions={INITIAL_DISCUSSIONS}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        onNavigateView={vi.fn()}
        onSelectReport={vi.fn()}
        onSelectProgram={vi.fn()}
      />,
    );
    await waitFor(() => expect(document.querySelector<HTMLInputElement>("input")).toBeTruthy());
    const input = document.querySelector<HTMLInputElement>("input")!;
    // Type a matching query, keyboard navigate & Enter (covers matchAllTokens, highlightMatch, handleKeyDown, report onSelect)
    fireEvent.change(input, { target: { value: "a" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "Enter" });

    // Switch through each tab (Reports, Programs, Discussions, Team) and click hits + hover
    for (const [label, matchText] of [
      ["Programs", INITIAL_PROGRAMS[0].name],
      ["Discussions", INITIAL_DISCUSSIONS[0].senderName],
      ["Team", INITIAL_TRIAGE_MEMBERS[0].name],
      ["Reports", INITIAL_REPORTS[0].title],
    ]) {
      const btn = Array.from(document.querySelectorAll("button")).find((b) =>
        b.textContent?.toLowerCase().startsWith(label.toLowerCase()),
      );
      if (btn) {
        fireEvent.click(btn);
        const matchRow = Array.from(document.querySelectorAll<HTMLElement>("button")).find((b) =>
          b.textContent?.includes(matchText),
        );
        if (matchRow) {
          fireEvent.mouseEnter(matchRow);
          fireEvent.click(matchRow);
        }
      }
    }
    // Non-matching query (idx === -1) + Clear button (line 348)
    fireEvent.change(input, { target: { value: "zzzz-no-match" } });
    const clearBtn = Array.from(document.querySelectorAll("button")).find(
      (b) => b.getAttribute("aria-label") === "Clear search" || b.textContent?.trim() === "Clear",
    );
    if (clearBtn) fireEvent.click(clearBtn);
    sm.unmount();
  });

  it("covers ConnectGithubModal and GitHubCommitPicker (repos, commits, errors, manual toggle)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const onConnected = vi.fn();
    const onClose = vi.fn();

    const cg = renderWithMantine(<ConnectGithubModal opened onClose={onClose} onConnected={onConnected} />);
    const form = document.querySelector("form")!;
    // Empty token validation
    fireEvent.submit(form);

    const tokenInput = document.querySelector<HTMLInputElement>('input[type="password"]')!;
    fireEvent.change(tokenInput, { target: { value: "ghp_valid123" } });

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ ok: false, error: "Bad PAT" }), { status: 401 }));
    fireEvent.submit(form);
    await waitFor(() => expect(document.body.textContent).toContain("Bad PAT"));

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 2, totalPrivateRepos: 1, orgs: [] },
        }),
        { status: 200 },
      ),
    );
    fireEvent.submit(form);
    await waitFor(() => expect(onConnected).toHaveBeenCalled(), { timeout: 2000 });
    cg.unmount();

    // GitHubCommitPicker: disconnected with no repo -> covers empty repos & empty commits return branches + manual commit input + onConnected (line 464)
    const onConnFromEmpty = vi.fn();
    fetchSpy.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/github/user")) {
        return new Response(
          JSON.stringify({
            ok: true,
            user: { login: "bob", name: "Bob", avatarUrl: "", htmlUrl: "", publicRepos: 1, totalPrivateRepos: 0, orgs: [] },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true, repos: [], commits: [] }), { status: 200 });
    });
    const cpEmpty = renderWithMantine(
      <GitHubCommitPicker
        currentOrgId="org-1"
        connection={null}
        onConnectionChange={onConnFromEmpty}
        selectedRepo=""
        onRepoChange={vi.fn()}
        targetBranch="main"
        onBranchChange={vi.fn()}
        selectedCommitSha=""
        onCommitChange={vi.fn()}
        onCommitSelectedDirectly={vi.fn()}
      />,
    );
    // Click manual SHA mode toggle if present, then edit all manual inputs (repo, branch, commit SHA line 357)
    cpEmpty.container.querySelectorAll("button").forEach((b) => {
      if (b.textContent?.match(/Manual|Enter manually/i)) fireEvent.click(b);
    });
    cpEmpty.container.querySelectorAll("input").forEach((inp) => {
      fireEvent.change(inp, { target: { value: "abcdef1234567890" } });
    });
    // Open Connect modal from picker, submit PAT to cover line 464 (onConnectionChange)
    const connectBtn = Array.from(cpEmpty.container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Connect/i),
    );
    if (connectBtn) {
      fireEvent.click(connectBtn);
      await waitFor(() => expect(document.querySelector('input[type="password"]')).toBeTruthy());
      const pw = document.querySelector<HTMLInputElement>('input[type="password"]')!;
      const mf = document.querySelector("form")!;
      fireEvent.change(pw, { target: { value: "ghp_bob" } });
      fireEvent.submit(mf);
      await waitFor(() => expect(onConnFromEmpty).toHaveBeenCalled(), { timeout: 2000 });
    }
    cpEmpty.unmount();

    // GitHubCommitPicker: connected with invalid selectedRepo (no slash) -> covers fetchCommits early return (lines 103-104)
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ ok: true, repos: [] }), { status: 200 }));
    const cpNoRepo = renderWithMantine(
      <GitHubCommitPicker
        currentOrgId="org-1"
        connection={{
          connected: true,
          token: "ghp_tok",
          user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 0, totalPrivateRepos: 0, orgs: [] },
          selectedRepo: "noslash",
          selectedBranch: "main",
        }}
        onConnectionChange={vi.fn()}
        selectedRepo="noslash"
        onRepoChange={vi.fn()}
        targetBranch="main"
        onBranchChange={vi.fn()}
        selectedCommitSha=""
        onCommitChange={vi.fn()}
        onCommitSelectedDirectly={vi.fn()}
      />,
    );
    await waitFor(() => expect(fetchSpy).toHaveBeenCalled());
    // Click Refresh commits button with invalid selectedRepo ("noslash") to trigger lines 103-104
    cpNoRepo.container.querySelectorAll("button").forEach((b) => {
      if (b.textContent?.match(/Refresh/i) || b.getAttribute("title")?.match(/Refresh/i)) {
        fireEvent.click(b);
      }
    });
    cpNoRepo.unmount();

    // GitHubCommitPicker: connected error branches for repos & commits
    fetchSpy.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/github/repos")) {
        return new Response(JSON.stringify({ ok: false, error: "Repo fetch failed" }), { status: 500 });
      }
      return new Response(JSON.stringify({ ok: false, error: "Commit fetch failed" }), { status: 500 });
    });
    const cpErr = renderWithMantine(
      <GitHubCommitPicker
        currentOrgId="org-1"
        connection={{
          connected: true,
          token: "ghp_tok",
          user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 2, totalPrivateRepos: 1, orgs: [] },
          selectedRepo: "acme/api",
          selectedBranch: "main",
        }}
        onConnectionChange={vi.fn()}
        selectedRepo="acme/api"
        onRepoChange={vi.fn()}
        targetBranch="main"
        onBranchChange={vi.fn()}
        selectedCommitSha=""
        onCommitChange={vi.fn()}
        onCommitSelectedDirectly={vi.fn()}
      />,
    );
    await waitFor(() => expect(cpErr.container.textContent).toMatch(/Commit fetch failed|Repo fetch failed/i));
    cpErr.unmount();

    // GitHubCommitPicker: connected happy path (repos + commits + select repo + change branch + select commit card & button)
    fetchSpy.mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/github/repos")) {
        return new Response(
          JSON.stringify({
            ok: true,
            repos: [
              { fullName: "acme/api", name: "api", owner: "acme", ownerAvatar: null, isPrivate: false, defaultBranch: "develop", updatedAt: "2026-12-01", description: "API", htmlUrl: "" },
              { fullName: "acme/web", name: "web", owner: "acme", ownerAvatar: null, isPrivate: true, defaultBranch: "main", updatedAt: "2026-12-01", description: "Web", htmlUrl: "" },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("/api/github/user")) {
        return new Response(
          JSON.stringify({
            ok: true,
            user: { login: "bob", name: "Bob", avatarUrl: "", htmlUrl: "", publicRepos: 1, totalPrivateRepos: 0, orgs: [] },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          commits: [
            { sha: "abcdef1234567890", shortSha: "abcdef1", message: "Fix bug", fullMessage: "Fix bug", authorName: "Alice", authorEmail: "a@x.com", authorLogin: "alice", authorAvatar: null, committedAt: "2026-12-01", gpgVerified: true, gpgReason: "valid", htmlUrl: "" },
          ],
        }),
        { status: 200 },
      );
    });
    const cp2 = renderWithMantine(
      <GitHubCommitPicker
        currentOrgId="org-1"
        connection={{
          connected: true,
          token: "ghp_tok",
          user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 2, totalPrivateRepos: 1, orgs: [] },
          selectedRepo: "acme/api",
          selectedBranch: "main",
        }}
        onConnectionChange={vi.fn()}
        selectedRepo="acme/api"
        onRepoChange={vi.fn()}
        targetBranch="main"
        onBranchChange={vi.fn()}
        selectedCommitSha="different-sha"
        onCommitChange={vi.fn()}
        onCommitSelectedDirectly={vi.fn()}
      />,
    );
    await waitFor(() => expect(cp2.container.textContent).toContain("Fix bug"));
    // Select repo option from Mantine Select
    cp2.container.querySelectorAll("input").forEach((inp) => {
      fireEvent.click(inp);
      fireEvent.change(inp, { target: { value: "release" } });
    });
    document.querySelectorAll('[role="option"]').forEach((opt) => fireEvent.click(opt));
    // Click commit row AND inner Select button
    const commitRow = Array.from(cp2.container.querySelectorAll<HTMLElement>("div")).find((d) =>
      d.textContent?.includes("Fix bug") && d.style.cursor === "pointer",
    );
    if (commitRow) fireEvent.click(commitRow);
    const selectCommitBtn = Array.from(cp2.container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Select|Selected/i),
    );
    if (selectCommitBtn) fireEvent.click(selectCommitBtn);

    cp2.unmount();
  });
});
