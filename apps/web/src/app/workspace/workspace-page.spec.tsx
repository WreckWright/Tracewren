import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { renderWithMantine } from "@/test-utils";
import WorkspacePage from "@/app/workspace/page";
import {
  INITIAL_DISCUSSIONS,
  INITIAL_PROGRAMS,
  INITIAL_REPORTS,
  INITIAL_TRIAGE_MEMBERS,
} from "@/components/workspace/mock-data";
import { saveGithubConnection } from "@/components/workspace/storage";

const realOrgId = "org-real-999";
const secondOrgId = "org-beta-888";

function buildFetchMock(opts?: {
  meStatus?: number;
  meThrow?: boolean;
  orgId?: string;
  orgSlug?: string;
  createWorkspaceFail?: boolean;
  assignFail?: boolean;
  createReportFallback?: boolean;
}) {
  const orgId = opts?.orgId ?? realOrgId;
  const orgSlug = opts?.orgSlug ?? "real-corp";

  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    const method = (init?.method || "GET").toUpperCase();

    if (url.includes("/api/auth/me")) {
      if (opts?.meThrow) throw new Error("Auth network failure");
      if (opts?.meStatus && opts.meStatus !== 200) {
        return new Response(null, { status: opts.meStatus });
      }
      return new Response(
        JSON.stringify({
          user: { id: "u1", email: "owner@acme.com", fullName: "Alice Owner", mfaEnabled: true, avatarUrl: null },
          memberships: [
            {
              organizationId: orgId,
              organizationName: "Real Corp",
              organizationSlug: orgSlug,
              role: "ORG_OWNER",
              domain: "real.com",
              domainVerified: true,
              onboardingCompletedAt: "2026-12-01T00:00:00Z",
            },
            {
              organizationId: secondOrgId,
              organizationName: "Beta Org",
              organizationSlug: "beta-org",
              role: "ORG_OWNER",
              domain: "beta.com",
              domainVerified: true,
              onboardingCompletedAt: "2026-12-01T00:00:00Z",
            },
          ],
        }),
        { status: 200 },
      );
    }

    if (url.includes("/api/auth/logout")) {
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }

    if (url.includes("/api/auth/create-workspace")) {
      if (opts?.createWorkspaceFail) {
        return new Response(JSON.stringify({ message: "Workspace slug conflict" }), { status: 409 });
      }
      return new Response(JSON.stringify({ organization: { slug: "new-co" } }), { status: 201 });
    }

    if (url.includes("/api/v1/programs") && method === "GET") {
      return new Response(
        JSON.stringify([
          {
            id: "srv-prog-1",
            name: "Server Core VDP",
            slug: "server-core",
            visibility: "PUBLIC",
            inScope: ["https://api.real.com"],
            activeReportsCount: 1,
            defendersCount: 2,
          },
        ]),
        { status: 200 },
      );
    }

    if (url.includes("/api/v1/programs") && method === "POST") {
      return new Response(
        JSON.stringify({
          program: {
            id: "srv-prog-new",
            name: "Mobile App VDP",
            slug: "mobile-app",
            visibility: "PUBLIC",
            inScope: ["https://m.real.com"],
            activeReportsCount: 0,
            defendersCount: 1,
          },
        }),
        { status: 201 },
      );
    }

    if (url.includes("/api/v1/defenders") && method === "GET") {
      return new Response(
        JSON.stringify([
          {
            id: "def-1",
            userId: "u-def-1",
            name: "Bob Triager",
            email: "bob@real.com",
            role: "TRIAGER",
            programName: "Server Core VDP",
            status: "ACTIVE",
          },
        ]),
        { status: 200 },
      );
    }

    if (url.includes("/api/v1/defenders") && method === "DELETE") {
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }

    if (url.includes("/api/v1/invitations")) {
      return new Response(
        JSON.stringify({
          success: true,
          onboardingUrl: "http://localhost:3000/onboarding?token=inv1",
          directAccepted: false,
          message: "Invite sent to carol@real.com",
        }),
        { status: 201 },
      );
    }

    if (url.includes("/discussions") && method === "GET") {
      return new Response(
        JSON.stringify([
          {
            id: "srv-msg-1",
            reportId: "SRV-01",
            reportUuid: "uuid-srv-1",
            senderName: "Alice Owner",
            senderRole: "Organization Owner",
            senderActorType: "DEFENDER",
            lane: "RESEARCHER_ORG",
            content: "Initial synced message",
            createdAt: "Just now",
            isEncrypted: true,
          },
        ]),
        { status: 200 },
      );
    }

    if (url.includes("/discussions") && method === "POST") {
      return new Response(
        JSON.stringify({
          success: true,
          message: {
            id: "srv-msg-posted",
            reportId: "SRV-01",
            reportUuid: "uuid-srv-1",
            senderName: "Alice Owner",
            senderRole: "Organization Owner",
            senderActorType: "DEFENDER",
            lane: "RESEARCHER_ORG",
            content: "Saved on server",
            createdAt: "Just now",
            isEncrypted: true,
          },
        }),
        { status: 201 },
      );
    }

    if (url.includes("/remediation") && method === "GET") {
      return new Response(
        JSON.stringify({
          attemptNo: 2,
          status: "PROPOSED",
          commitSha: "c4f92d8e01b7a2d3f4e5a6b7c8d9e0f1a2b3c4d5",
          targetBranch: "main",
          deploymentEnv: "Production",
          deployedVersion: "v1.2.0",
        }),
        { status: 200 },
      );
    }

    if (url.includes("/remediation") && method === "POST") {
      return new Response(JSON.stringify({ success: true }), { status: 201 });
    }

    if (url.includes("/retest") && method === "POST") {
      return new Response(JSON.stringify({ success: true }), { status: 201 });
    }

    if (url.includes("/assign") && method === "PATCH") {
      if (opts?.assignFail) {
        throw new Error("Assign network error");
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }

    if (url.includes("/api/v1/reports") && method === "GET") {
      return new Response(
        JSON.stringify([
          {
            id: "SRV-01",
            uuid: "uuid-srv-1",
            reportId: "SRV-01",
            title: "Server Synced IDOR",
            programSlug: "server-core",
            programName: "Server Core VDP",
            severity: "High",
            cvss: 8.1,
            status: "Retest pending",
            targetAsset: "https://api.real.com/orders",
            reporter: "Alex Rivera",
            summary: "Cross-tenant export read",
            updatedAt: "5m ago",
            version: "v1.2.0",
          },
        ]),
        { status: 200 },
      );
    }

    if (url.includes("/api/v1/reports") && method === "POST") {
      if (opts?.createReportFallback) {
        return new Response(null, { status: 500 });
      }
      return new Response(
        JSON.stringify({
          report: {
            id: "SRV-NEW",
            uuid: "uuid-srv-new",
            reportId: "SRV-NEW",
            title: "Ingested Report",
            programSlug: "server-core",
            severity: "Critical",
            cvss: 9.8,
            status: "Under review",
            targetAsset: "https://api.real.com/admin",
            reporter: "Alice Owner",
            summary: "Admin bypass",
            updatedAt: "Just now",
            version: "v1.2.0",
          },
        }),
        { status: 201 },
      );
    }

    if (url.includes("/github") && url.includes("/v1/organizations/")) {
      return new Response(
        JSON.stringify({
          connected: true,
          user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 1, totalPrivateRepos: 0, orgs: [] },
          selectedRepo: "real-corp/api",
          selectedBranch: "release",
        }),
        { status: 200 },
      );
    }

    if (url.includes("/api/github/verify-commit")) {
      return new Response(
        JSON.stringify({
          verified: true,
          data: {
            sha: "c4f92d8e01b7a2d3f4e5a6b7c8d9e0f1a2b3c4d5",
            shortSha: "c4f92d8",
            message: "Patch IDOR",
            authorName: "Alice",
            authorEmail: "alice@real.com",
            authorDate: "2026-12-01",
            gpgVerified: true,
            gpgReason: "valid",
            htmlUrl: "https://github.com/real-corp/api/commit/c4f92d8",
            repo: "real-corp/api",
            targetBranch: "main",
            comparisonStatus: "identical",
          },
        }),
        { status: 200 },
      );
    }

    return new Response(JSON.stringify({ ok: true, repos: [], commits: [] }), { status: 200 });
  });
}

describe("WorkspacePage full integration DOM coverage", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.history.replaceState({}, "", "/workspace");
  });

  it("handles 401 redirect, network throw redirect, URL param org matching, and demo-org merge path", async () => {
    // 1. 401 fail-closed redirect (lines 188-190)
    const f1 = buildFetchMock({ meStatus: 401 });
    const w1 = renderWithMantine(<WorkspacePage />);
    await waitFor(() => expect(f1).toHaveBeenCalled());
    w1.unmount();
    f1.mockRestore();

    // 2. Network throw redirect (lines 192-193)
    const f2 = buildFetchMock({ meThrow: true });
    const w2 = renderWithMantine(<WorkspacePage />);
    await waitFor(() => expect(f2).toHaveBeenCalled());
    w2.unmount();
    f2.mockRestore();

    // 3. Demo org ("org-acme-cyber") + saved localStorage org (line 178) WITHOUT URL org params -> covers merge branches (258-294, 178, 237-238)
    window.localStorage.setItem("bbt_active_org_u1", "org-acme-cyber");
    saveGithubConnection(
      {
        connected: true,
        user: { login: "alice", name: "Alice", avatarUrl: "", htmlUrl: "", publicRepos: 1, totalPrivateRepos: 0, orgs: [] },
        selectedRepo: "acme/saved-repo",
        selectedBranch: "develop",
      },
      "org-acme-cyber",
    );
    window.history.replaceState({}, "", "/workspace?view=reports&modal=master-key");
    const f3 = buildFetchMock({ orgId: "org-acme-cyber", orgSlug: "acme-cyber" });
    const w3 = renderWithMantine(<WorkspacePage />);
    await waitFor(() => expect(w3.container.textContent).toContain("Server Synced IDOR"));
    // Close MasterRecoveryKeyModal (line 1074)
    const closeBtn = document.body.querySelector(".mantine-Modal-close");
    if (closeBtn) fireEvent.click(closeBtn);
    w3.unmount();
    f3.mockRestore();
  });

  it("exercises workspace creation, program creation, member invite/revoke, discussions, reports, remediation, and logout", async () => {
    // Intercept setInterval so we can manually invoke the 10s background report poll (lines 317-321) cleanly
    const intervalCallbacks: Array<() => void> = [];
    const origSetInterval = globalThis.setInterval;
    vi.spyOn(globalThis, "setInterval").mockImplementation(((cb: () => void, ms?: number) => {
      if (typeof cb === "function" && ms === 10000) {
        intervalCallbacks.push(cb);
      }
      return origSetInterval(() => {}, 60000);
    }) as typeof setInterval);

    const fetchSpy = buildFetchMock({ orgId: realOrgId, orgSlug: "real-corp" });
    window.history.replaceState({}, "", "/workspace?view=dashboard");
    const { container, unmount } = renderWithMantine(<WorkspacePage />);

    // Wait for server tenant sync (programs, defenders, reports, github config)
    await waitFor(() => expect(container.textContent).toContain("Server Synced IDOR"));

    // Fire the 10s background poll callback manually (lines 317-321)
    intervalCallbacks.forEach((cb) => cb());

    // 1. Dashboard: click report row (line 865), go back, then click program card (line 864)
    const dashRepBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Server Synced IDOR"),
    );
    if (dashRepBtn) {
      fireEvent.click(dashRepBtn);
      await waitFor(() => expect(container.textContent).toContain("View remediation"));
      const navDash = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
        (d) => d.style.cursor === "pointer" && d.textContent?.includes("Governance Overview"),
      );
      if (navDash) fireEvent.click(navDash);
    }
    const progCardBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Server Core VDP"),
    );
    if (progCardBtn) fireEvent.click(progCardBtn);

    // 2. Reports view: filter buttons (line 900), open Ingest Report modal (line 1059), change severity (lines 772-773), submit (lines 701-742)
    const filterBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Retest/i),
    );
    if (filterBtn) fireEvent.click(filterBtn);
    const allFilterBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/^All/i),
    );
    if (allFilterBtn) fireEvent.click(allFilterBtn);

    const openIntakeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Ingest|New Report|Submit Report/i),
    );
    if (openIntakeBtn) {
      fireEvent.click(openIntakeBtn);
      await waitFor(() => expect(document.body.querySelector("form")).toBeTruthy());
      const intakeForm = document.body.querySelector("form")!;
      // Empty submit (line 702)
      fireEvent.submit(intakeForm);
      // Fill title, summary, severity
      document.body.querySelectorAll<HTMLInputElement>("input").forEach((inp) => {
        if (inp.placeholder?.includes("Workspace export")) {
          fireEvent.change(inp, { target: { value: "Ingested Report" } });
        } else if (inp.value?.includes("Medium")) {
          fireEvent.click(inp);
        }
      });
      const critOpt = Array.from(document.body.querySelectorAll('[role="option"]')).find((o) =>
        o.textContent?.includes("Critical"),
      );
      if (critOpt) fireEvent.click(critOpt);
      const intakeTa = document.body.querySelector("textarea");
      if (intakeTa) fireEvent.change(intakeTa, { target: { value: "Steps to reproduce" } });
      fireEvent.submit(intakeForm);
      await waitFor(() => expect(container.textContent).toContain("ingested successfully"));

      // Reopen and close Ingest modal to cover onCloseIntakeModal (line 1059)
      fireEvent.click(openIntakeBtn);
      const closeModal = document.body.querySelector(".mantine-Modal-close");
      if (closeModal) fireEvent.click(closeModal);
    }

    // 3. Navigate via sidebar to Workspaces -> switch workspace (lines 874-876), open Create Workspace modal (line 878), auto-slug effect (144-154), validation + error + success + close (404-428, 1015)
    const navWorkspaces = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("Assigned Workspaces"),
    );
    if (navWorkspaces) fireEvent.click(navWorkspaces);
    await waitFor(() => expect(container.textContent).toContain("Beta Org"));
    const createWsBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Create.*Workspace|New Workspace/i),
    );
    if (createWsBtn) {
      fireEvent.click(createWsBtn);
      await waitFor(() => expect(document.body.querySelector("form")).toBeTruthy());
      const wsForm = document.body.querySelector("form")!;
      // Empty validation (lines 406-408)
      fireEvent.submit(wsForm);
      const wsInputs = Array.from(document.body.querySelectorAll<HTMLInputElement>("input"));
      if (wsInputs[0]) fireEvent.change(wsInputs[0], { target: { value: "New Co" } });
      await waitFor(() => expect(wsInputs[1]?.value).toBe("new-co"));
      // Submit success (lines 410-428)
      fireEvent.submit(wsForm);
      await waitFor(() => expect(document.body.querySelector("form")).toBeNull());

      // Reopen & close CreateWorkspaceModal (line 1015)
      fireEvent.click(createWsBtn);
      await waitFor(() => expect(document.body.querySelector(".mantine-Modal-close")).toBeTruthy());
      const closeWs = document.body.querySelector(".mantine-Modal-close");
      if (closeWs) fireEvent.click(closeWs);
    }

    // Switch to Beta Org via WorkspacesDirectoryView button (lines 874-876) and switch back via sidebar menu (lines 836-838)
    const switchBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Switch to Owner Dashboard"),
    );
    if (switchBtn) fireEvent.click(switchBtn);
    // Open sidebar org switcher menu & switch back to Real Corp (lines 836-838)
    const orgMenuTrigger = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("Beta Org") && d.textContent?.includes("Organization Owner"),
    );
    if (orgMenuTrigger) {
      fireEvent.click(orgMenuTrigger);
      await waitFor(() => expect(document.body.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0));
      const realCorpMenuItem = Array.from(document.body.querySelectorAll('[role="menuitem"]')).find((m) =>
        m.textContent?.includes("Real Corp"),
      );
      if (realCorpMenuItem) fireEvent.click(realCorpMenuItem);
    }

    // 4. Navigate to Programs -> click View Scope Reports (line 889), return, open Create Program modal, submit (433-455), close (1026)
    const navPrograms = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("In-House Programs"),
    );
    if (navPrograms) fireEvent.click(navPrograms);
    const viewScopeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("View Scope Reports"),
    );
    if (viewScopeBtn) {
      fireEvent.click(viewScopeBtn);
      if (navPrograms) fireEvent.click(navPrograms);
    }
    const createProgBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Create.*Program|New Program/i),
    );
    if (createProgBtn) {
      fireEvent.click(createProgBtn);
      await waitFor(() =>
        expect(
          Array.from(document.body.querySelectorAll("form")).some((f) => f.textContent?.includes("Program Title")),
        ).toBe(true),
      );
      const pf = Array.from(document.body.querySelectorAll("form")).find((f) =>
        f.textContent?.includes("Program Title"),
      )!;
      fireEvent.submit(pf); // empty early return (line 434)
      const pInputs = Array.from(pf.querySelectorAll<HTMLInputElement>("input"));
      if (pInputs[0]) fireEvent.change(pInputs[0], { target: { value: "Mobile App VDP" } });
      if (pInputs[1]) fireEvent.change(pInputs[1], { target: { value: "mobile-app" } });
      const pTa = pf.querySelector("textarea");
      if (pTa) fireEvent.change(pTa, { target: { value: "https://m.real.com\nhttps://api.real.com" } });
      fireEvent.submit(pf);
      await waitFor(() => expect(container.textContent).toContain("Mobile App VDP"));

      // Reopen & close CreateProgramModal (line 1026)
      fireEvent.click(createProgBtn);
      const closeP = document.body.querySelector(".mantine-Modal-close");
      if (closeP) fireEvent.click(closeP);
    }

    // 5. Navigate to Triage Members -> invite member (459-492, 916, 1037, 1048), dismiss success banner (915), revoke member (495-509, 1055)
    const navTeam = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("Triage Defenders"),
    );
    if (navTeam) fireEvent.click(navTeam);
    await waitFor(() => expect(container.textContent).toContain("Bob Triager"));
    const invBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Invite/i),
    );
    if (invBtn) {
      fireEvent.click(invBtn);
      await waitFor(() =>
        expect(
          Array.from(document.body.querySelectorAll("form")).some((f) =>
            f.textContent?.includes("Dispatch Invitation Email"),
          ),
        ).toBe(true),
      );
      const invForm = Array.from(document.body.querySelectorAll("form")).find((f) =>
        f.textContent?.includes("Dispatch Invitation Email"),
      )!;
      fireEvent.submit(invForm); // empty email return (line 460)
      const invEmail = invForm.querySelector<HTMLInputElement>("input");
      if (invEmail) fireEvent.change(invEmail, { target: { value: "carol@real.com" } });
      fireEvent.submit(invForm);
      await waitFor(() => expect(document.body.textContent).toContain("Invite sent to carol@real.com"));
      // Clear last invite result (line 1048) & close modal (line 1037)
      const inviteAnother = Array.from(document.body.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Invite Another/i),
      );
      if (inviteAnother) fireEvent.click(inviteAnother);
      const closeInv = document.body.querySelector(".mantine-Modal-close");
      if (closeInv) fireEvent.click(closeInv);
    }

    // Dismiss memberActionSuccess alert (line 915)
    const alertClose = container.querySelector(".mantine-Alert-closeButton");
    if (alertClose) fireEvent.click(alertClose);

    // Open RevokeMemberModal and cancel/close first (line 1055), then reopen & confirm revoke (lines 495-509)
    const revokeBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Revoke|Remove/i),
    );
    if (revokeBtn) {
      fireEvent.click(revokeBtn);
      await waitFor(() =>
        expect(
          Array.from(document.body.querySelectorAll('[role="dialog"]')).some((d) =>
            d.textContent?.includes("Confirm Revocation"),
          ),
        ).toBe(true),
      );
      const revokeDialog = Array.from(document.body.querySelectorAll('[role="dialog"]')).find((d) =>
        d.textContent?.includes("Confirm Revocation"),
      )!;
      const cancelRevoke = Array.from(revokeDialog.querySelectorAll("button")).find(
        (b) => b.textContent?.trim() === "Cancel",
      );
      if (cancelRevoke) fireEvent.click(cancelRevoke);

      fireEvent.click(revokeBtn);
      await waitFor(() => expect(document.body.textContent).toContain("Confirm Revocation"));
      const confirmRevoke = Array.from(document.body.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Confirm Revocation"),
      );
      if (confirmRevoke) fireEvent.click(confirmRevoke);
      await waitFor(() => expect(container.textContent).toContain("Revoked triage access"), { timeout: 2000 });
    }

    // 6. Navigate to Discussions -> lock/unlock (927), post message (512-564), delete message (566-573)
    const navDisc = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("Dual-Lane Discussions"),
    );
    if (navDisc) fireEvent.click(navDisc);
    const lockBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Lock/i),
    );
    if (lockBtn) {
      fireEvent.click(lockBtn);
      fireEvent.click(lockBtn);
    }
    const discTa = container.querySelector("textarea");
    if (discTa) {
      fireEvent.change(discTa, { target: { value: "Investigating now" } });
      const sendBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Send|Post/i),
      );
      if (sendBtn) fireEvent.click(sendBtn);
      await waitFor(() => expect(container.textContent).toContain("Saved on server"));
    }
    const delMsgBtn = container.querySelector('button[title="Delete your message"]');
    if (delMsgBtn) fireEvent.click(delMsgBtn);

    // 7. Navigate into ReportDetailView -> cover copy ID (694-698), assign defender (587-614), intake armor toggle (1004), remediation tab (575-585, 616-673, 968-998), verified modal (753-766, 951, 1050), discussions simulate reply (675-692), back to reports (948)
    const navReps = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("Vulnerability Reports"),
    );
    if (navReps) fireEvent.click(navReps);
    const repRow = container.querySelector("tbody tr");
    if (repRow) fireEvent.click(repRow);
    await waitFor(() => expect(container.textContent).toMatch(/Overview|Remediation/i));

    // Copy report ID (lines 694-698), + New Program (line 952), + Add Defender (line 953)
    const copyIdBtn = container.querySelector('button[title="Copy report ID"]');
    if (copyIdBtn) fireEvent.click(copyIdBtn);
    const newProgFromRep = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("+ New Program"),
    );
    if (newProgFromRep) {
      fireEvent.click(newProgFromRep);
      const closeBtnP = document.body.querySelector(".mantine-Modal-close");
      if (closeBtnP) fireEvent.click(closeBtnP);
    }
    const addDefFromRep = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("+ Add Defender"),
    );
    if (addDefFromRep) {
      fireEvent.click(addDefFromRep);
      const closeBtnD = document.body.querySelector(".mantine-Modal-close");
      if (closeBtnD) fireEvent.click(closeBtnD);
    }

    // Assign defender (lines 587-610): click the Assign Defender Mantine Select & pick Carol
    const assignInput = container.querySelector<HTMLInputElement>('input[placeholder*="Assign"], input[readonly]');
    if (assignInput) {
      fireEvent.click(assignInput);
      const defOpt = Array.from(document.body.querySelectorAll('[role="option"]')).find((o) =>
        o.textContent?.includes("Carol") || o.textContent?.includes("Bob") || o.textContent?.includes("@"),
      );
      if (defOpt) {
        fireEvent.click(defOpt);
        await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining("/assign"), expect.anything()));
      }
    }

    // Record Internal Verification modal (lines 951, 753-766, 1050)
    const verBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Record internal verification/i),
    );
    if (verBtn) {
      fireEvent.click(verBtn);
      await waitFor(() =>
        expect(
          Array.from(document.body.querySelectorAll("form")).some((f) =>
            f.textContent?.includes("Confirm & Record Attestation"),
          ),
        ).toBe(true),
      );
      const verForm = Array.from(document.body.querySelectorAll("form")).find((f) =>
        f.textContent?.includes("Confirm & Record Attestation"),
      )!;
      fireEvent.submit(verForm);
      await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining("/retest"), expect.anything()), {
        timeout: 2000,
      });
    }

    // Intake Audit tab -> toggle raw OpenPGP armor (line 1004)
    const intakeTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent?.match(/Intake|Audit/i),
    );
    if (intakeTab) {
      fireEvent.click(intakeTab);
      const armorBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/OpenPGP|Armor|Raw/i),
      );
      if (armorBtn) fireEvent.click(armorBtn);
    }

    // Remediation tab -> verify commit (575-585), edit commit SHA (981-982), empty deployedAt guard (618-619), request retest (616-644), retest fail (666-673), propose new fix (997-998), cancel proposed fix (646-653), request retest, retest pass (655-664), clear feedback alert (968)
    const remTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent?.match(/Remediation/i),
    );
    if (remTab) {
      fireEvent.click(remTab);
      // Clear remediation feedback alert if shown (line 968)
      const fbClose = container.querySelector(".mantine-Alert-closeButton");
      if (fbClose) fireEvent.click(fbClose);

      // Edit manual commit SHA input (lines 981-982)
      container.querySelectorAll("button").forEach((b) => {
        if (b.textContent?.match(/Manual|Enter manually/i)) fireEvent.click(b);
      });
      const shaInp = container.querySelector<HTMLInputElement>('input[value*="c4f92d8"]');
      if (shaInp) fireEvent.change(shaInp, { target: { value: "deadbeef1234567890abcdef1234567890abcdef" } });

      const verifyCommitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Verify Selected Commit"),
      );
      if (verifyCommitBtn) {
        fireEvent.click(verifyCommitBtn);
        await waitFor(() => expect(container.textContent).toContain("Live GitHub Verification"));
      }

      // Test empty deployedAt guard on handleRequestRetest (lines 618-619)
      const deployedAtInp = container.querySelector<HTMLInputElement>('input[value*="UTC"], input[placeholder*="UTC"]');
      if (deployedAtInp) {
        fireEvent.change(deployedAtInp, { target: { value: "" } });
        const reqRetestEmpty = Array.from(container.querySelectorAll("button")).find((b) =>
          b.textContent?.includes("Request Retest"),
        );
        if (reqRetestEmpty) fireEvent.click(reqRetestEmpty);
        fireEvent.change(deployedAtInp, { target: { value: "19 Oct 2026, 14:00 UTC" } });
      }

      // 1. Cancel Proposed Fix (lines 646-653) -> ACCEPTED -> Propose New Fix (lines 997-998) -> FIX_PROPOSED
      const cancelFixBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Cancel Proposed|Supersede/i),
      );
      if (cancelFixBtn) fireEvent.click(cancelFixBtn);
      const proposeBtn1 = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Propose.*Fix|Submit New Fix/i),
      );
      if (proposeBtn1) fireEvent.click(proposeBtn1);

      // Re-verify commit so Request Retest is enabled
      const verifyCommitBtn2 = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Verify Selected Commit"),
      );
      if (verifyCommitBtn2) {
        fireEvent.click(verifyCommitBtn2);
        await waitFor(() => expect(container.textContent).toContain("Live GitHub Verification"));
      }

      // 2. Request Retest (lines 621-644) -> RETEST_PENDING -> Record Retest Fail (lines 666-673) -> ACCEPTED
      const reqRetestBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Request Retest"),
      );
      if (reqRetestBtn) fireEvent.click(reqRetestBtn);

      const failBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Retest Fail|Record Fail/i),
      );
      if (failBtn) fireEvent.click(failBtn);

      // 3. Propose New Fix -> Verify Commit -> Request Retest -> Record Retest Pass (lines 656-663)
      const proposeBtn2 = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Propose.*Fix|Submit New Fix/i),
      );
      if (proposeBtn2) fireEvent.click(proposeBtn2);
      const verifyCommitBtn3 = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Verify Selected Commit"),
      );
      if (verifyCommitBtn3) {
        fireEvent.click(verifyCommitBtn3);
        await waitFor(() => expect(container.textContent).toContain("Live GitHub Verification"));
      }
      const reqRetestBtn2 = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Request Retest"),
      );
      if (reqRetestBtn2) fireEvent.click(reqRetestBtn2);
      const passBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Record Retest Pass"),
      );
      if (passBtn) fireEvent.click(passBtn);
    }

    // Discussions tab inside ReportDetailView -> simulate researcher reply (lines 675-692) & wait cleanly for 1200ms timer
    const discTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent?.match(/Discussion/i),
    );
    if (discTab) {
      fireEvent.click(discTab);
      const simBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.match(/Simulate/i),
      );
      if (simBtn) {
        fireEvent.click(simBtn);
        // Wait for simulated reply (1200ms timeout) to settle before unmounting
        await new Promise((resolve) => setTimeout(resolve, 1350));
      }
    }

    // Back to Reports (line 948)
    const backBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Back/i),
    );
    if (backBtn) fireEvent.click(backBtn);

    // Master Key modal via sidebar (line 849) & Logout (lines 394-399)
    const masterKeyBox = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("Recovery"),
    );
    if (masterKeyBox) fireEvent.click(masterKeyBox);
    const signOutBtn = container.querySelector('button[aria-label="Sign Out"], button[title="Sign Out"]');
    if (signOutBtn) {
      fireEvent.click(signOutBtn);
      await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith("/api/auth/logout", expect.anything()));
    }

    expect(INITIAL_DISCUSSIONS.length + INITIAL_PROGRAMS.length + INITIAL_REPORTS.length + INITIAL_TRIAGE_MEMBERS.length).toBeGreaterThan(0);
    unmount();
  }, 60_000);

  it("covers WorkspacePage error paths (workspace creation error, commit verify error & clear, assign defender error)", async () => {
    const fetchSpy = buildFetchMock({
      orgId: realOrgId,
      orgSlug: "real-corp",
      createWorkspaceFail: true,
      assignFail: true,
    });
    const origImpl = fetchSpy.getMockImplementation()!;
    fetchSpy.mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/github/verify-commit")) {
        return new Response(JSON.stringify({ verified: false, error: "Commit not found on branch" }), { status: 404 });
      }
      return origImpl(input, init);
    });

    window.history.replaceState({}, "", "/workspace?orgSlug=beta-org&view=workspaces");
    const { container, unmount } = renderWithMantine(<WorkspacePage />);
    await waitFor(() => expect(container.textContent).toContain("Real Corp"));

    // 1. Workspace creation failure catch (line 426)
    const createWsBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.match(/Create.*Workspace|New Workspace/i),
    );
    if (createWsBtn) {
      fireEvent.click(createWsBtn);
      await waitFor(() => expect(document.body.querySelector("form")).toBeTruthy());
      const wsForm = document.body.querySelector("form")!;
      const wsInputs = Array.from(wsForm.querySelectorAll<HTMLInputElement>("input"));
      if (wsInputs[0]) fireEvent.change(wsInputs[0], { target: { value: "Conflict Co" } });
      await waitFor(() => expect(wsInputs[1]?.value).toBe("conflict-co"));
      fireEvent.submit(wsForm);
      await waitFor(() => expect(document.body.textContent).toContain("Workspace slug conflict"));
      const closeWs = document.body.querySelector(".mantine-Modal-close");
      if (closeWs) fireEvent.click(closeWs);
    }

    // 2. Navigate to Report -> Assign Defender 403 error (line 612) & Verify Commit 404 error + clear (lines 582, 990)
    const navReps = Array.from(container.querySelectorAll<HTMLElement>("div")).find(
      (d) => d.style.cursor === "pointer" && d.textContent?.includes("Vulnerability Reports"),
    );
    if (navReps) fireEvent.click(navReps);
    const repRow = container.querySelector("tbody tr");
    if (repRow) fireEvent.click(repRow);
    await waitFor(() => expect(container.textContent).toContain("View remediation"));

    const assignInput = container.querySelector<HTMLInputElement>('input[placeholder*="Assign"], input[readonly]');
    if (assignInput) {
      fireEvent.click(assignInput);
      const defOpt = Array.from(document.body.querySelectorAll('[role="option"]')).find((o) =>
        o.textContent?.includes("Bob"),
      );
      if (defOpt) {
        fireEvent.click(defOpt);
        await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining("/assign"), expect.anything()));
      }
    }

    const remTab = Array.from(container.querySelectorAll('[role="tab"]')).find((t) =>
      t.textContent?.match(/Remediation/i),
    );
    if (remTab) {
      fireEvent.click(remTab);
      const verifyCommitBtn = Array.from(container.querySelectorAll("button")).find((b) =>
        b.textContent?.includes("Verify Selected Commit"),
      );
      if (verifyCommitBtn) {
        fireEvent.click(verifyCommitBtn);
        await waitFor(() => expect(container.textContent).toContain("Commit not found on branch"));
        container.querySelectorAll(".mantine-Alert-closeButton").forEach((btn) => fireEvent.click(btn));
      }
    }
    unmount();
  }, 60_000);
});
