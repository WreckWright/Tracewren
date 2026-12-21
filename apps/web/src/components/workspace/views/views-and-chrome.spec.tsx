import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { renderWithMantine } from "@/test-utils";
import { INITIAL_DISCUSSIONS, INITIAL_PROGRAMS, INITIAL_REPORTS, INITIAL_TRIAGE_MEMBERS } from "../mock-data";
import { CvssCalculatorWidget } from "../CvssCalculatorWidget";
import { WorkspaceHeader } from "../WorkspaceHeader";
import { WorkspaceSidebar } from "../WorkspaceSidebar";
import { WorkspaceSearchBar } from "../WorkspaceSearchBar";
import { CvssCalculatorPageView } from "./CvssCalculatorPageView";
import { DiscussionsDirectoryView } from "./DiscussionsDirectoryView";
import { GovernanceOverviewView } from "./GovernanceOverviewView";
import { InHouseProgramsView } from "./InHouseProgramsView";
import { OverviewStatCards } from "./OverviewStatCards";
import { ProgramBubbleSelector } from "./ProgramBubbleSelector";
import { ReportsQueueView } from "./ReportsQueueView";
import { TriageMembersView } from "./TriageMembersView";
import { WorkspacesDirectoryView } from "./WorkspacesDirectoryView";

const mockUser = {
  id: "u-1",
  email: "owner@acme.com",
  fullName: "Alice Owner",
  mfaEnabled: true,
  avatarUrl: null,
};

const mockOrg = {
  organizationId: "org-1",
  organizationName: "Acme Cyber",
  organizationSlug: "acme-cyber",
  role: "ORG_OWNER",
  domain: "acme.com",
  domainVerified: true,
  onboardingCompletedAt: null,
};

describe("Workspace views, chrome, search bar & CVSS widget DOM coverage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("covers CvssCalculatorWidget and CvssCalculatorPageView across metric toggles and copy", () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    const w = renderWithMantine(<CvssCalculatorWidget />);
    const buttons = Array.from(w.container.querySelectorAll("button"));
    // Click all three CIA "N" buttons -> score 0.0 (NONE, Slate #64748B)
    buttons.filter((b) => b.textContent?.trim() === "N").forEach((b) => fireEvent.click(b));
    // Now set Physical (P) + High (H) AC + High (H) PR + Required (R) UI + Unchanged (U) + ONE CIA "L" button -> score LOW (Teal #0D9488)
    buttons.filter((b) => b.textContent?.includes("Physical (P)")).forEach((b) => fireEvent.click(b));
    buttons.filter((b) => b.textContent?.includes("High (H)")).forEach((b) => fireEvent.click(b));
    buttons.filter((b) => b.textContent?.includes("Required (R)")).forEach((b) => fireEvent.click(b));
    buttons.filter((b) => b.textContent?.includes("Unchanged (U)")).forEach((b) => fireEvent.click(b));
    const ciaLowBtns = buttons.filter((b) => b.textContent?.trim() === "L");
    if (ciaLowBtns[0]) fireEvent.click(ciaLowBtns[0]);
    // Then click remaining buttons (including Copy Vector)
    buttons.forEach((b) => fireEvent.click(b));
    w.unmount();

    const pv = renderWithMantine(<CvssCalculatorPageView />);
    expect(pv.container.textContent).toContain("CVSS");
    pv.unmount();
  });

  it("covers WorkspaceHeader, WorkspaceSidebar, and WorkspaceSearchBar", async () => {
    // Seed valid JSON readIds AND corrupted JSON readIds to cover WorkspaceHeader lines 75-81
    window.localStorage.setItem("caulvyn_read_notif_org-1", JSON.stringify(["retest-1"]));
    const hValid = renderWithMantine(
      <WorkspaceHeader
        viewMode="report"
        setViewMode={vi.fn()}
        selectedReportId={INITIAL_REPORTS[0].id}
        activeOrg={mockOrg}
        user={{ ...mockUser, fullName: INITIAL_DISCUSSIONS[0].senderName }}
        setMobileMenuOpen={vi.fn()}
        setSelectedReportId={vi.fn()}
        selectedProgramSlug={INITIAL_PROGRAMS[0].slug}
        onSelectProgramSlug={vi.fn()}
        activeReportStatus="Retest pending"
        reportsList={[
          INITIAL_REPORTS[0],
          { ...INITIAL_REPORTS[0], id: "REP-UNDER", reportId: "REP-UNDER", status: "Under review" },
        ]}
        programsList={INITIAL_PROGRAMS}
        discussions={[
          INITIAL_DISCUSSIONS[0],
          { ...INITIAL_DISCUSSIONS[0], id: "d-other", senderName: "External Researcher" },
        ]}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
      />,
    );
    await waitFor(() => expect(hValid.container.textContent).toContain("Reports"));
    // Click hamburger mobile menu (line 193) and workspace org pill (line 207)
    const mobMenuBtn = hValid.container.querySelector('button[aria-label="Open mobile navigation menu"]');
    if (mobMenuBtn) fireEvent.click(mobMenuBtn);
    const switchWsPill = hValid.container.querySelector('button[title="Switch Workspace"]');
    if (switchWsPill) fireEvent.click(switchWsPill);

    // Click breadcrumb "Reports" (<p> tag, line 261)
    const breadcrumbReports = Array.from(hValid.container.querySelectorAll("p, span, button")).find(
      (el) => el.textContent?.trim() === "Reports",
    );
    if (breadcrumbReports) fireEvent.click(breadcrumbReports);

    // Open notification menu, click an unread notification item FIRST (covers line 155), then reopen & click Mark all read (lines 380-386)
    const bellBtn = Array.from(hValid.container.querySelectorAll("button")).find((b) =>
      b.getAttribute("aria-label")?.toLowerCase().includes("notification"),
    );
    if (bellBtn) {
      fireEvent.click(bellBtn);
      await waitFor(() => expect(document.body.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0));
      const notifItems = Array.from(document.body.querySelectorAll('[role="menuitem"]'));
      if (notifItems[0]) fireEvent.click(notifItems[0]);

      fireEvent.click(bellBtn);
      await waitFor(() => expect(document.body.textContent).toContain("Mark all read"));
      const markAll = Array.from(document.body.querySelectorAll("button, a, span, p")).find((el) =>
        el.textContent?.includes("Mark all read"),
      );
      if (markAll) {
        fireEvent.mouseDown(markAll);
        fireEvent.click(markAll);
      }
    }

    // Exercise embedded search bar callbacks onSelectReport & onSelectProgram (lines 306-311)
    const headerSearchInp = hValid.container.querySelector<HTMLInputElement>("input");
    if (headerSearchInp) {
      fireEvent.focus(headerSearchInp);
      fireEvent.change(headerSearchInp, { target: { value: "a" } });
      await waitFor(() => expect(document.body.querySelectorAll("button").length).toBeGreaterThan(2));
      // Switch tabs & click hits inside header's WorkspaceSearchBar
      for (const tabLabel of ["Reports", "Programs"]) {
        const tbtn = Array.from(hValid.container.querySelectorAll("button")).find((b) =>
          b.textContent?.startsWith(tabLabel),
        );
        if (tbtn) {
          fireEvent.mouseDown(tbtn);
          fireEvent.click(tbtn);
        }
        const hitBtn = Array.from(hValid.container.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("Core") || b.textContent?.includes(INITIAL_REPORTS[0].id),
        );
        if (hitBtn) fireEvent.click(hitBtn);
        fireEvent.focus(headerSearchInp);
        fireEvent.change(headerSearchInp, { target: { value: "a" } });
      }
    }
    hValid.unmount();

    // Corrupted JSON readIds -> covers catch block (line 81)
    window.localStorage.setItem("caulvyn_read_notif_org-1", "{bad-json");
    for (const viewMode of ["dashboard", "workspaces", "programs", "reports", "triage-members", "discussions", "cvss-calculator"] as const) {
      const h = renderWithMantine(
        <WorkspaceHeader
          viewMode={viewMode}
          setViewMode={vi.fn()}
          selectedReportId={INITIAL_REPORTS[0].id}
          activeOrg={mockOrg}
          user={mockUser}
          setMobileMenuOpen={vi.fn()}
          setSelectedReportId={vi.fn()}
          selectedProgramSlug={INITIAL_PROGRAMS[0].slug}
          onSelectProgramSlug={vi.fn()}
          activeReportStatus="Retest pending"
          reportsList={INITIAL_REPORTS}
          programsList={INITIAL_PROGRAMS}
          discussions={INITIAL_DISCUSSIONS}
          triageMembers={INITIAL_TRIAGE_MEMBERS}
        />,
      );
      await waitFor(() => expect(h.container.textContent).toBeTruthy());
      h.unmount();
    }

    // WorkspaceSidebar: expanded + mobile drawer open + click every nav button, master key button, org switcher menu, drawer close
    const sb = renderWithMantine(
      <WorkspaceSidebar
        viewMode="dashboard"
        setViewMode={vi.fn()}
        sidebarCollapsed={false}
        setSidebarCollapsed={vi.fn()}
        mobileMenuOpen
        setMobileMenuOpen={vi.fn()}
        activeOrg={mockOrg}
        memberships={[
          mockOrg,
          { ...mockOrg, organizationId: "org-2", organizationName: "Beta", organizationSlug: "beta" },
        ]}
        setActiveOrgId={vi.fn()}
        setModalOpen={vi.fn()}
        user={mockUser}
        handleLogout={vi.fn()}
        loggingOut={false}
        programsList={INITIAL_PROGRAMS}
        reportsList={INITIAL_REPORTS}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        discussions={INITIAL_DISCUSSIONS}
        onOpenMasterKeyModal={vi.fn()}
        onSelectProgramSlug={vi.fn()}
      />,
    );
    // Click all buttons AND clickable cursor:pointer Box nav items in container & mobile Drawer portal (document.body)
    document.body.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    Array.from(document.body.querySelectorAll<HTMLElement>("div"))
      .filter((d) => d.style.cursor === "pointer")
      .forEach((el) => fireEvent.click(el));
    // Open workspace switcher menu & click org item + View All Workspaces + Create New Workspace
    await waitFor(() => expect(document.body.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0));
    Array.from(document.body.querySelectorAll('[role="menuitem"]')).forEach((item) => fireEvent.click(item));
    // Trigger Drawer onClose via Escape
    fireEvent.keyDown(document.body, { key: "Escape" });
    sb.unmount();

    // WorkspaceSidebar collapsed: click expand + all icon nav Box items (lines 409-513) + org menu
    const sbCollapsed = renderWithMantine(
      <WorkspaceSidebar
        viewMode="reports"
        setViewMode={vi.fn()}
        sidebarCollapsed
        setSidebarCollapsed={vi.fn()}
        mobileMenuOpen={false}
        setMobileMenuOpen={vi.fn()}
        activeOrg={mockOrg}
        memberships={[
          mockOrg,
          { ...mockOrg, organizationId: "org-2", organizationName: "Beta", organizationSlug: "beta" },
        ]}
        setActiveOrgId={vi.fn()}
        setModalOpen={vi.fn()}
        user={mockUser}
        handleLogout={vi.fn()}
        loggingOut={false}
        programsList={INITIAL_PROGRAMS}
        reportsList={INITIAL_REPORTS}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        discussions={INITIAL_DISCUSSIONS}
        onOpenMasterKeyModal={vi.fn()}
        onSelectProgramSlug={vi.fn()}
      />,
    );
    sbCollapsed.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    Array.from(sbCollapsed.container.querySelectorAll<HTMLElement>("div"))
      .filter((d) => d.style.cursor === "pointer")
      .forEach((el) => fireEvent.click(el));
    document.body.querySelectorAll('[role="menuitem"]').forEach((item) => fireEvent.click(item));
    sbCollapsed.unmount();

    // WorkspaceSearchBar: Cmd/Ctrl+K desktop & mobile, hover, focus, Escape, tab clicks, hit clicks (all 4 types), clear button, outside click, mobile modal
    const search = renderWithMantine(
      <WorkspaceSearchBar
        reportsList={INITIAL_REPORTS}
        programsList={INITIAL_PROGRAMS}
        discussions={INITIAL_DISCUSSIONS}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        onNavigateView={vi.fn()}
        onSelectReport={vi.fn()}
        onSelectProgram={vi.fn()}
      />,
    );
    // Desktop Cmd+K (innerWidth >= 992 -> lines 152, 156-157)
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1280 });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });

    const inp = search.container.querySelector<HTMLInputElement>("input")!;
    const wrapper = inp.parentElement!;
    fireEvent.mouseEnter(wrapper);
    fireEvent.mouseLeave(wrapper);
    fireEvent.click(wrapper);
    fireEvent.focus(inp);
    fireEvent.change(inp, { target: { value: "a" } });
    fireEvent.keyDown(inp, { key: "ArrowDown" });
    fireEvent.keyDown(inp, { key: "ArrowUp" });
    fireEvent.keyDown(inp, { key: "Enter" }); // lines 322-324
    fireEvent.focus(inp);
    fireEvent.keyDown(inp, { key: "Escape" }); // lines 311-313

    // Re-open, cycle through every tab, mouseDown/mouseEnter/click hits of every category (reports, programs, discussions, team)
    for (const [tabText, matchText] of [
      ["Reports", INITIAL_REPORTS[0].title],
      ["Programs", INITIAL_PROGRAMS[0].name],
      ["Discussions", INITIAL_DISCUSSIONS[0].senderName],
      ["Team", INITIAL_TRIAGE_MEMBERS[0].name],
    ]) {
      fireEvent.focus(inp);
      fireEvent.change(inp, { target: { value: "a" } });
      const tabBtn = Array.from(search.container.querySelectorAll("button")).find((b) =>
        b.textContent?.startsWith(tabText),
      );
      if (tabBtn) {
        fireEvent.mouseDown(tabBtn);
        fireEvent.click(tabBtn);
      }
      const matchBtn = Array.from(search.container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes(matchText),
      );
      if (matchBtn) {
        fireEvent.mouseDown(matchBtn);
        fireEvent.mouseEnter(matchBtn);
        fireEvent.click(matchBtn);
      }
    }
    // Clear button inside desktop search bar (lines 585-589) + outside mousedown (lines 168-169)
    fireEvent.focus(inp);
    fireEvent.change(inp, { target: { value: "nonmatching-xyz-token" } });
    const clearBtn = Array.from(search.container.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Clear",
    );
    if (clearBtn) {
      fireEvent.mouseDown(clearBtn);
      fireEvent.click(clearBtn);
    }
    fireEvent.mouseDown(document.body);

    // Mobile search trigger button (line 488)
    const mobileTriggerBtn = search.container.querySelector('button[aria-label="Search workspace"]');
    if (mobileTriggerBtn) {
      fireEvent.click(mobileTriggerBtn);
      await waitFor(() =>
        expect(document.body.querySelector('input[placeholder="Search reports, programs, messages..."]')).toBeTruthy(),
      );
      const modalInp0 = document.body.querySelector<HTMLInputElement>(
        'input[placeholder="Search reports, programs, messages..."]',
      )!;
      fireEvent.keyDown(modalInp0, { key: "Escape" });
    }

    // Mobile Cmd+K (innerWidth < 992 -> line 154) opens mobile search modal (lines 651, 685, 702)
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 500 });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await waitFor(() =>
      expect(document.body.querySelector('input[placeholder="Search reports, programs, messages..."]')).toBeTruthy(),
    );
    const modalInput = document.body.querySelector<HTMLInputElement>(
      'input[placeholder="Search reports, programs, messages..."]',
    )!;
    fireEvent.change(modalInput, { target: { value: "core" } });
    const modalClear = Array.from(document.body.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Clear" && !search.container.contains(b),
    );
    if (modalClear) fireEvent.click(modalClear);
    fireEvent.keyDown(modalInput, { key: "Escape" });
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 1280 });
    search.unmount();
  });

  it("covers all 8 remaining workspace views", async () => {
    // GovernanceOverviewView: with callbacks, without callbacks (lines 191, 333), and empty arrays (lines 44, 49)
    const gov = renderWithMantine(
      <GovernanceOverviewView
        activeOrg={mockOrg}
        programsList={INITIAL_PROGRAMS}
        reportsList={INITIAL_REPORTS}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        setCreateProgOpen={vi.fn()}
        setInviteMemberOpen={vi.fn()}
        setViewMode={vi.fn()}
        onSelectProgramReports={vi.fn()}
        onInspectReport={vi.fn()}
      />,
    );
    gov.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    gov.unmount();

    const govNoCbs = renderWithMantine(
      <GovernanceOverviewView
        activeOrg={mockOrg}
        programsList={INITIAL_PROGRAMS}
        reportsList={INITIAL_REPORTS}
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        setCreateProgOpen={vi.fn()}
        setInviteMemberOpen={vi.fn()}
        setViewMode={vi.fn()}
      />,
    );
    govNoCbs.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    govNoCbs.unmount();

    const govEmpty = renderWithMantine(
      <GovernanceOverviewView
        activeOrg={mockOrg}
        programsList={INITIAL_PROGRAMS}
        reportsList={[]}
        triageMembers={[]}
        setCreateProgOpen={vi.fn()}
        setInviteMemberOpen={vi.fn()}
        setViewMode={vi.fn()}
        onSelectProgramReports={vi.fn()}
        onInspectReport={vi.fn()}
      />,
    );
    govEmpty.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    govEmpty.unmount();

    const stats = renderWithMantine(
      <OverviewStatCards
        openReportsCount={3}
        totalReportsCount={5}
        retestCount={2}
        criticalHighCount={1}
        programsCount={2}
        totalDefenders={4}
        onNavigate={vi.fn()}
      />,
    );
    stats.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    stats.unmount();

    // ProgramBubbleSelector: include web/portal + 6 distinct fallback names so hash % 3 hits 0, 1, AND 2 (lines 73, 114, 129)
    const bubbles = renderWithMantine(
      <ProgramBubbleSelector
        programsList={[
          ...INITIAL_PROGRAMS,
          { ...INITIAL_PROGRAMS[0], id: "p-api", slug: "api-gateway", name: "API Gateway" },
          { ...INITIAL_PROGRAMS[0], id: "p-mob", slug: "mobile-ios", name: "Mobile iOS" },
          { ...INITIAL_PROGRAMS[0], id: "p-cloud", slug: "cloud-edge", name: "Cloud Edge" },
          { ...INITIAL_PROGRAMS[0], id: "p-web", slug: "web-portal", name: "Web Portal" },
          { ...INITIAL_PROGRAMS[0], id: "p-pay", slug: "billing-pay", name: "Billing Pay" },
          { ...INITIAL_PROGRAMS[0], id: "p-auth", slug: "auth-sso", name: "Auth SSO" },
          { ...INITIAL_PROGRAMS[0], id: "p-f0", slug: "alpha-x", name: "Alpha X" },
          { ...INITIAL_PROGRAMS[0], id: "p-f1", slug: "beta-y", name: "Beta Y" },
          { ...INITIAL_PROGRAMS[0], id: "p-f2", slug: "gamma-z", name: "Gamma Z" },
          { ...INITIAL_PROGRAMS[0], id: "p-f3", slug: "delta-q", name: "Delta Q" },
          { ...INITIAL_PROGRAMS[0], id: "p-f4", slug: "omega-w", name: "Omega W" },
        ]}
        reportsList={INITIAL_REPORTS}
        selectedProgramSlug={INITIAL_PROGRAMS[0].slug}
        onSelectProgram={vi.fn()}
      />,
    );
    bubbles.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    bubbles.unmount();

    // InHouseProgramsView: click "Active reports:" <p> (lines 97-98) AND render without callback (line 114)
    const ih = renderWithMantine(
      <InHouseProgramsView
        programsList={INITIAL_PROGRAMS}
        reportsList={INITIAL_REPORTS}
        setCreateProgOpen={vi.fn()}
        setViewMode={vi.fn()}
        onSelectProgramReports={vi.fn()}
      />,
    );
    ih.container.querySelectorAll("button, a, p").forEach((el) => {
      if (el.tagName !== "P" || el.textContent?.includes("Active reports:")) {
        fireEvent.click(el);
      }
    });
    ih.unmount();

    const ihNoCb = renderWithMantine(
      <InHouseProgramsView
        programsList={INITIAL_PROGRAMS}
        reportsList={INITIAL_REPORTS}
        setCreateProgOpen={vi.fn()}
        setViewMode={vi.fn()}
      />,
    );
    ihNoCb.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    ihNoCb.unmount();

    // ReportsQueueView: with selectedProgramSlug set (filtered + empty program state), row click, clear filter, ingest button
    for (const filter of ["all", "retest", "resolved", "assigned"]) {
      const rq = renderWithMantine(
        <ReportsQueueView
          reportsList={[
            ...INITIAL_REPORTS,
            { ...INITIAL_REPORTS[0], id: "REP-UNASSIGNED", reportId: "REP-UNASSIGNED", assignedTo: undefined, assignedEmail: undefined },
          ]}
          programsList={INITIAL_PROGRAMS}
          selectedProgramSlug={INITIAL_PROGRAMS[0].slug}
          onSelectProgramSlug={vi.fn()}
          reportFilter={filter}
          setReportFilter={vi.fn()}
          intakeFeedback="Report saved"
          setIntakeFeedback={vi.fn()}
          setIntakeModalOpen={vi.fn()}
          setSelectedReportId={vi.fn()}
          setViewMode={vi.fn()}
          currentUserEmail="sarah@acme.com"
          currentUserName="Sarah Chen"
        />,
      );
      rq.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
      if (filter === "all") {
        // Click program filter Menu.Items (lines 157, 176)
        await waitFor(() => expect(document.body.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0));
        Array.from(document.body.querySelectorAll('[role="menuitem"]')).forEach((mi) => fireEvent.click(mi));
      }
      rq.container.querySelectorAll("tr").forEach((tr) => fireEvent.click(tr));
      rq.unmount();
    }
    // Empty filtered queue state (lines 437, 445)
    const rqEmpty = renderWithMantine(
      <ReportsQueueView
        reportsList={[]}
        programsList={INITIAL_PROGRAMS}
        selectedProgramSlug={INITIAL_PROGRAMS[0].slug}
        onSelectProgramSlug={vi.fn()}
        reportFilter="all"
        setReportFilter={vi.fn()}
        intakeFeedback={null}
        setIntakeFeedback={vi.fn()}
        setIntakeModalOpen={vi.fn()}
        setSelectedReportId={vi.fn()}
        setViewMode={vi.fn()}
        currentUserEmail="sarah@acme.com"
        currentUserName="Sarah Chen"
      />,
    );
    rqEmpty.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    rqEmpty.unmount();

    const tm = renderWithMantine(
      <TriageMembersView
        triageMembers={INITIAL_TRIAGE_MEMBERS}
        memberActionSuccess="Member updated"
        onClearMemberActionSuccess={vi.fn()}
        onOpenInviteModal={vi.fn()}
        onSelectRemoveTarget={vi.fn()}
      />,
    );
    tm.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    tm.unmount();

    // WorkspacesDirectoryView: include a second ORG_OWNER org to click "Switch to Owner Dashboard" (line 342)
    const wd = renderWithMantine(
      <WorkspacesDirectoryView
        memberships={[
          mockOrg,
          { ...mockOrg, organizationId: "org-2", organizationName: "Beta Owner", organizationSlug: "beta-owner", role: "ORG_OWNER" },
          { ...mockOrg, organizationId: "org-3", organizationName: "Gamma Def", organizationSlug: "gamma-def", role: "ORG_DEFENDER" },
        ]}
        activeOrgId="org-1"
        onSelectWorkspace={vi.fn()}
        onOpenCreateModal={vi.fn()}
        userEmail="owner@acme.com"
      />,
    );
    wd.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    wd.unmount();

    // DiscussionsDirectoryView: include message authored by currentUserName ("Sarah Chen") for delete button (line 461), plus report item button click (lines 128-129, 248)
    const reportWithUuid = { ...INITIAL_REPORTS[0], uuid: "uuid-rep-1" };
    const disc = renderWithMantine(
      <DiscussionsDirectoryView
        discussions={[
          ...INITIAL_DISCUSSIONS,
          {
            ...INITIAL_DISCUSSIONS[0],
            id: "msg-own-1",
            reportId: reportWithUuid.id,
            reportUuid: "uuid-rep-1",
            senderName: "Sarah Chen",
            lane: "RESEARCHER_ORG",
          },
        ]}
        discussionLane="RESEARCHER_ORG"
        onDiscussionLaneChange={vi.fn()}
        threadLocked={false}
        onToggleThreadLocked={vi.fn()}
        newDiscussionText="Hello researcher"
        onNewDiscussionTextChange={vi.fn()}
        onPostDiscussionMessage={vi.fn()}
        onDeleteDiscussion={vi.fn()}
        programsList={INITIAL_PROGRAMS}
        reportsList={[reportWithUuid, ...INITIAL_REPORTS.slice(1)]}
        currentReportId={reportWithUuid.id}
        onSelectReportId={vi.fn()}
        currentUserName="Sarah Chen"
      />,
    );
    // Click report selector button (lines 128-129, 248) and delete message button (line 461) explicitly before bubble clicks
    const reportRowBtn = Array.from(disc.container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes(reportWithUuid.title),
    );
    if (reportRowBtn) fireEvent.click(reportRowBtn);
    const deleteMsgBtn = disc.container.querySelector('button[title="Delete your message"]');
    if (deleteMsgBtn) fireEvent.click(deleteMsgBtn);
    disc.container.querySelectorAll("button").forEach((b) => fireEvent.click(b));
    const searchInp = disc.container.querySelector<HTMLInputElement>("input[type='text'], input:not([type='radio'])");
    if (searchInp) {
      fireEvent.change(searchInp, { target: { value: "export" } });
      fireEvent.change(searchInp, { target: { value: "" } });
    }
    const internalLaneRadio = disc.container.querySelector<HTMLInputElement>('input[value="REVIEWER_INTERNAL"]');
    if (internalLaneRadio) fireEvent.click(internalLaneRadio);
    const ta = disc.container.querySelector("textarea");
    if (ta) {
      fireEvent.change(ta, { target: { value: "Update" } });
      fireEvent.keyDown(ta, { key: "Enter", ctrlKey: true });
    }
    disc.unmount();
  });
});
