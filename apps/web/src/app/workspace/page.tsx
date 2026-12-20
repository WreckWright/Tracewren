"use client";

import React, { useEffect, useState } from "react";
import { Box, Loader, Stack, Text } from "@mantine/core";
import {
  clearCachedAuthUser,
  setCachedAuthUser,
} from "@/lib/auth-session-cache";

// Workspace Types
import {
  DiscussionMessageItem,
  Membership,
  ProgramItem,
  ReportItem,
  TriageMemberItem,
  UserProfile,
  ViewMode,
  formatRole,
} from "@/components/workspace/types";
import {
  loadSavedPrograms,
  savePrograms,
  loadSavedReports,
  saveReports,
  loadSavedMembers,
  saveMembers,
  loadSavedDiscussions,
  saveDiscussions,
  loadGithubConnection,
  syncServerTenantState,
  fetchServerReports,
  fetchServerDiscussions,
  fetchDiscussionEncryptionTargets,
  postServerDiscussion,
  fetchServerRemediation,
  postServerRemediation,
  transitionServerReportState,
  revokeServerDefender,
  fetchServerGithubConfig,
} from "@/components/workspace/storage";
import {
  createWorkspaceApi,
  createProgramApi,
  sendMemberInviteApi,
  verifyGitHubCommitApi,
  executeGitHubCommitVerification,
  assignReportDefenderApi,
} from "@/components/workspace/workspace-actions";
import { encryptForRecipients, parseProgramKeyringArmor } from "@/lib/openpgp-v6";

// Workspace Navigation Shell & Viewport
import { WorkspaceHeader } from "@/components/workspace/WorkspaceHeader";
import { GitHubCommitData } from "@/components/workspace/report/tabs/ReportRemediationTab";
import { WorkspaceSidebar } from "@/components/workspace/WorkspaceSidebar";
import { WorkspaceViewport } from "@/components/workspace/WorkspaceViewport";

// Dialog Modals Container
import { WorkspaceModalsContainer } from "@/components/workspace/modals/WorkspaceModalsContainer";
import type { InternalVerificationAttestation } from "@/components/workspace/modals/RecordInternalVerificationModal";
import { InviteResult } from "@/components/workspace/modals/InviteMemberModal";
import {
  generateSlugFromName,
  mergeServerMembers,
  mergeServerPrograms,
  parseWorkspaceUrlParams,
  resolveInitialOrgId,
} from "./workspace-helpers";

export default function WorkspacePage() {
  // Session & Identity State
  const [user, setUser] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  // Navigation & Shell State
  const [viewMode, setViewMode] = useState<ViewMode>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpened, setMobileNavOpened] = useState(false);
  const [reportFilter, setReportFilter] = useState<"all" | "retest" | "resolved">("all");
  const [selectedProgramSlug, setSelectedProgramSlug] = useState<string | null>(null);
  const [selectedReportId, setSelectedReportId] = useState("");
  const [activeTab, setActiveTab] = useState<string | null>("overview");
  const [discussionLane, setDiscussionLane] = useState<"RESEARCHER_ORG" | "REVIEWER_INTERNAL">("RESEARCHER_ORG");

  // Domain Collections State
  const [discussions, setDiscussions] = useState<DiscussionMessageItem[]>([]);
  const [programsList, setProgramsList] = useState<ProgramItem[]>([]);
  const [triageMembers, setTriageMembers] = useState<TriageMemberItem[]>([]);
  const [reportsList, setReportsList] = useState<ReportItem[]>([]);

  // Modals Visibility & Form States
  const [modalOpen, setModalOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState(""), [newSlug, setNewSlug] = useState(""), [newDomain, setNewDomain] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false), [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createProgOpen, setCreateProgOpen] = useState(false);
  const [newProgName, setNewProgName] = useState(""), [newProgSlug, setNewProgSlug] = useState("");
  const [newProgVisibility, setNewProgVisibility] = useState<string>("PUBLIC"), [newProgScope, setNewProgScope] = useState("");
  const [inviteMemberOpen, setInviteMemberOpen] = useState(false), [sendingInvite, setSendingInvite] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState(""), [newMemberRole, setNewMemberRole] = useState<string>("TRIAGER"), [newMemberProgram, setNewMemberProgram] = useState("Core Vulnerability Disclosure");
  const [lastInviteResult, setLastInviteResult] = useState<InviteResult | null>(null);
  const [copiedId, setCopiedId] = useState(false), [verifiedModalOpen, setVerifiedModalOpen] = useState(false), [masterKeyModalOpen, setMasterKeyModalOpen] = useState(false);

  // Triage Member Revocation State (SRS §2.4.2)
  const [removeMemberTarget, setRemoveMemberTarget] = useState<TriageMemberItem | null>(null);
  const [removingMember, setRemovingMember] = useState(false), [memberActionSuccess, setMemberActionSuccess] = useState<string | null>(null);

  // Dual-Lane Discussion Admin State
  const [threadLocked, setThreadLocked] = useState(false), [broadcastMode, setBroadcastMode] = useState(false), [newDiscussionText, setNewDiscussionText] = useState("");

  // FR-6 Git-Linked & Config-Snapshot Remediation Verification State
  const [remediationAttempt, setRemediationAttempt] = useState<number>(1);
  const [remediationState, setRemediationState] = useState<"FIX_PROPOSED" | "RETEST_PENDING" | "VERIFIED_RESEARCHER" | "ACCEPTED">("FIX_PROPOSED");
  const [repoName, setRepoName] = useState<string>(""), [commitSha, setCommitSha] = useState<string>("");
  const [targetBranch, setTargetBranch] = useState<string>("main"), [deploymentEnv, setDeploymentEnv] = useState<string>("Production");
  const [deployedVersion, setDeployedVersion] = useState<string>(""), [deployedAt, setDeployedAt] = useState<string>("");
  const [verifyingCommit, setVerifyingCommit] = useState<boolean>(false), [commitVerified, setCommitVerified] = useState<boolean>(false), [verifiedCommitData, setVerifiedCommitData] = useState<GitHubCommitData | null>(null);
  const [commitError, setCommitError] = useState<string | null>(null), [remediationFeedback, setRemediationFeedback] = useState<string | null>(null);

  // Real-Time Socket.io Discussion State
  const [socketLatency] = useState<number>(24);

  // Phase 1: Intake & Scope Verification State (Gate 1 - DoR)
  const [intakeModalOpen, setIntakeModalOpen] = useState(false);
  const [intakeProgramSlug, setIntakeProgramSlug] = useState("portal-disclosure"), [intakeTargetAsset, setIntakeTargetAsset] = useState("https://api.caulvyn.com/export");
  const [intakeTitle, setIntakeTitle] = useState(""), [intakeSummary, setIntakeSummary] = useState("");
  const [intakeSeverity, setIntakeSeverity] = useState<"Critical" | "High" | "Medium" | "Low">("Medium"), [intakeCvss, setIntakeCvss] = useState<number>(6.5);
  const [intakeSubmitting, setIntakeSubmitting] = useState(false), [intakeFeedback, setIntakeFeedback] = useState<string | null>(null), [showRawOpenPgpArmor, setShowRawOpenPgpArmor] = useState(false);

  // Auto-slug generator for new workspace
  useEffect(() => {
    if (!slugManuallyEdited && newOrgName) {
      const generated = generateSlugFromName(newOrgName);
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) setNewSlug(generated);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [newOrgName, slugManuallyEdited]);

  // Load user profile on mount
  const loadProfile = async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        if (data.user) setCachedAuthUser(data.user);
        const serverMemberships: Membership[] = Array.isArray(data.memberships) ? data.memberships : [];
        setMemberships(serverMemberships);
        if (serverMemberships.length > 0 && !activeOrgId) {
          const targetOrgId = resolveInitialOrgId(
            serverMemberships,
            data.user?.id,
            typeof window !== "undefined" ? window.location.search : undefined,
          );
          if (targetOrgId) {
            setActiveOrgId(targetOrgId);
            if (typeof window !== "undefined" && data.user?.id) {
              localStorage.setItem(`bbt_active_org_${data.user.id}`, targetOrgId);
            }
          }
        }
        setLoading(false);
        return;
      }
      clearCachedAuthUser();
      window.location.replace("/auth/login");
    } catch {
      window.location.replace("/auth/login");
    }
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      void loadProfile();
      if (typeof window !== "undefined") {
        const parsed = parseWorkspaceUrlParams(window.location.search);
        if (parsed.viewMode) setViewMode(parsed.viewMode);
        if (parsed.reportId) setSelectedReportId(parsed.reportId);
        if (parsed.tab) {
          setActiveTab(parsed.tab);
          setViewMode("report");
        }
        if (parsed.openMasterKey) setMasterKeyModalOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeOrg = memberships.find((m) => m.organizationId === activeOrgId) || memberships[0];
  const currentOrgId = activeOrg?.organizationId || activeOrgId || "org-acme-cyber";
  const currentOrgSlug = activeOrg?.organizationSlug || "acme-cyber";
  const isOrgOwner = activeOrg?.role === "ORG_OWNER" || activeOrg?.role === "Owner";
  const activeReport = reportsList.find((r) => r.id === selectedReportId) || reportsList[0];
  const userInitial = (user?.fullName?.trim()?.[0] || user?.email?.[0] || "T").toUpperCase();

  // Multi-Tenant Isolation Hydration (SRS §2 & Rule 20)
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (!activeOrgId && memberships.length > 0) {
        setActiveOrgId(memberships[0].organizationId);
        return;
      }

      setSelectedProgramSlug(null);

      const savedConn = loadGithubConnection(currentOrgId);
      if (savedConn?.selectedRepo) {
        setRepoName(savedConn.selectedRepo);
        if (savedConn.selectedBranch) setTargetBranch(savedConn.selectedBranch);
      } else if (currentOrgSlug && currentOrgSlug !== "acme-cyber" && repoName === "acme-cyber/core-api") {
        setRepoName(`${currentOrgSlug}/core-api`);
      }

      setProgramsList(loadSavedPrograms(currentOrgId));
      const savedReps = loadSavedReports(currentOrgId);
      setReportsList(savedReps);
      if (savedReps.length > 0) setSelectedReportId((prev) => savedReps.some((r) => r.id === prev) ? prev : savedReps[0].id);
      setTriageMembers(loadSavedMembers(currentOrgId));
      setDiscussions(loadSavedDiscussions(currentOrgId));
    });

    syncServerTenantState(currentOrgId, currentOrgSlug, {
      onPrograms: (serverProgs) => {
        setProgramsList((prev) => {
          const merged = mergeServerPrograms(prev, serverProgs, currentOrgId);
          if (merged !== prev) savePrograms(merged, currentOrgId);
          return merged;
        });
        if (serverProgs.length > 0) {
          setIntakeProgramSlug((prev) => (serverProgs.some((p) => p.slug === prev) ? prev : serverProgs[0].slug));
        }
      },
      onDefenders: (serverDefs) => {
        setTriageMembers((prev) => {
          const merged = mergeServerMembers(prev, serverDefs, currentOrgId);
          if (merged !== prev) saveMembers(merged, currentOrgId);
          return merged;
        });
      },
      onReports: (serverReps) => {
        setReportsList((prev) => {
          if (currentOrgId !== "org-acme-cyber" && serverReps.length > 0) {
            saveReports(serverReps, currentOrgId);
            return serverReps;
          }
          const existing = new Set(prev.map((r) => r.id));
          const additions = serverReps.filter((r) => !existing.has(r.id));
          if (additions.length === 0) return prev;
          const merged = [...additions, ...prev];
          saveReports(merged, currentOrgId);
          return merged;
        });
        if (serverReps.length > 0) {
          setSelectedReportId((prev) => serverReps.some((r) => r.id === prev) ? prev : serverReps[0].id);
        }
      },
      onGithubConfig: (cfg) => {
        if (cfg?.selectedRepo) {
          setRepoName(cfg.selectedRepo);
          if (cfg.selectedBranch) setTargetBranch(cfg.selectedBranch);
        }
      },
    });
    return () => {
      cancelled = true;
    };
  }, [activeOrgId, memberships, currentOrgId, currentOrgSlug]);

  // Live background poll for incoming reports & status updates (for real-time notifications & queue)
  useEffect(() => {
    if (!currentOrgId) return;
    let cancelled = false;
    const interval = setInterval(() => {
      fetchServerReports(currentOrgId, currentOrgSlug).then((serverReps) => {
        if (cancelled || !Array.isArray(serverReps) || serverReps.length === 0) return;
        setReportsList((prev) => {
          saveReports(serverReps, currentOrgId);
          return serverReps;
        });
      });
    }, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [currentOrgId, currentOrgSlug]);

  // Real-Time Database Hydration for Selected Report (Discussions & Remediation with 3s live polling)
  useEffect(() => {
    if (!selectedReportId) return;

    let cancelled = false;
    const targetReport = reportsList.find(
      (r) => r.id === selectedReportId || r.reportId === selectedReportId,
    );
    const targetDisplayId = targetReport?.id || selectedReportId;
    const targetUuid = targetReport?.uuid;
    const apiReportId = targetUuid || selectedReportId;

    const pollReportData = () => {
      fetchServerDiscussions(apiReportId).then((serverMsgs) => {
        if (cancelled) return;
        if (Array.isArray(serverMsgs)) {
          setDiscussions((prev) => {
            const otherReportMsgs = prev.filter((pm) => {
              const pmUuid = (pm as DiscussionMessageItem & { reportUuid?: string }).reportUuid;
              if (targetUuid && pmUuid) {
                return pmUuid !== targetUuid;
              }
              return pm.reportId !== targetDisplayId && pm.reportId !== selectedReportId;
            });
            const normalizedServer = serverMsgs.map((sm) => ({
              ...sm,
              reportId: targetDisplayId,
              reportUuid: targetUuid || (sm as DiscussionMessageItem & { reportUuid?: string }).reportUuid,
            }));
            const merged = [...otherReportMsgs, ...normalizedServer];
            saveDiscussions(merged, currentOrgId);
            return merged;
          });
        }
      });
      fetchServerRemediation(apiReportId).then((rem) => {
        if (cancelled) return;
        if (rem) {
          if (typeof rem.attemptNo === "number") setRemediationAttempt(rem.attemptNo);
          if (typeof rem.status === "string") {
            setRemediationState(
              rem.status === "DEPLOYED" ? "RETEST_PENDING" :
              rem.status === "VERIFIED" ? "VERIFIED_RESEARCHER" :
              rem.status === "PROPOSED" ? "FIX_PROPOSED" : "ACCEPTED"
            );
          }
          if (typeof rem.commitSha === "string") setCommitSha(rem.commitSha);
          if (typeof rem.targetBranch === "string") setTargetBranch(rem.targetBranch);
          if (typeof rem.deploymentEnv === "string") setDeploymentEnv(rem.deploymentEnv);
          if (typeof rem.deployedVersion === "string") setDeployedVersion(rem.deployedVersion);
        }
      });
    };

    pollReportData();
    const interval = setInterval(pollReportData, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [selectedReportId, currentOrgId, reportsList]);

  const handleLogout = async () => {
    setLoggingOut(true);
    clearCachedAuthUser();
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } finally {
      window.location.href = "/auth/login";
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!newOrgName.trim() || !newSlug.trim()) {
      setCreateError("Workspace name and URL slug are required.");
      return;
    }
    setCreating(true);
    try {
      const created = await createWorkspaceApi({
        orgName: newOrgName.trim(),
        slug: newSlug.trim(),
        domain: newDomain.trim() || undefined,
      });
      setModalOpen(false);
      setNewOrgName("");
      setNewSlug("");
      setNewDomain("");
      setSlugManuallyEdited(false);
      window.location.href = `/onboarding?slug=${encodeURIComponent(
        created.organizationSlug || created.slug || newSlug.trim()
      )}`;
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : "Failed to create workspace.");
    } finally {
      setCreating(false);
    }
  };

  const handleCreateProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProgName.trim() || !newProgSlug.trim()) return;

    const newProg = await createProgramApi({
      name: newProgName.trim(),
      slug: newProgSlug.trim(),
      visibility: newProgVisibility === "INVITE_ONLY" ? "INVITE_ONLY" : "PUBLIC",
      inScope: newProgScope.split("\n").filter((s) => s.trim().length > 0),
      safeHarborPolicy: "Standard safe harbor terms applied.",
      organizationId: currentOrgId,
      orgSlug: currentOrgSlug,
    });

    setProgramsList((prev) => {
      const updated = [...prev, newProg];
      savePrograms(updated, currentOrgId);
      return updated;
    });

    setCreateProgOpen(false);
    setNewProgName("");
    setNewProgSlug("");
    setNewProgScope("");
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberEmail.trim()) return;

    setSendingInvite(true);
    const targetEmail = newMemberEmail.trim();
    try {
      const { data, newMember } = await sendMemberInviteApi({
        email: targetEmail,
        role: newMemberRole,
        programName: newMemberProgram,
        organizationId: currentOrgId,
        programSlug: currentOrgSlug,
        inviterName: user?.fullName || undefined,
        inviterEmail: user?.email || undefined,
      });

      if (data?.success) {
        setLastInviteResult({
          success: true,
          onboardingUrl: data.onboardingUrl,
          directAccepted: data.directAccepted,
          message: data.message,
          recipient: targetEmail,
        });
      }
      setMemberActionSuccess(data?.message || `Invitation dispatched to ${targetEmail} for "${newMemberProgram}".`);
      setTriageMembers((prev) => {
        const updated = [...prev, newMember];
        saveMembers(updated, currentOrgId);
        return updated;
      });
    } finally {
      setSendingInvite(false);
    }
  };

  const handleConfirmRemoveMember = () => {
    if (!removeMemberTarget || removeMemberTarget.role === "ORG_OWNER") return;
    setRemovingMember(true);
    if (removeMemberTarget.id && !removeMemberTarget.id.startsWith("m-")) revokeServerDefender(removeMemberTarget.id);
    setTimeout(() => {
      setTriageMembers((prev) => {
        const updated = prev.filter((m) => m.id !== removeMemberTarget.id);
        saveMembers(updated, currentOrgId);
        return updated;
      });
      setMemberActionSuccess(`Revoked triage access for ${removeMemberTarget.name}. PGP keys rotated per SRS §2.4.2.`);
      setTimeout(() => setMemberActionSuccess(null), 4500);
      setRemovingMember(false);
      setRemoveMemberTarget(null);
    }, 250);
  };

  const handlePostDiscussionMessage = async () => {
    if (!newDiscussionText.trim() || threadLocked) return;
    const isOwner = activeOrg?.role === "ORG_OWNER" || activeOrg?.role === "Owner";
    const roleLabel = isOwner ? "Organization Owner" : formatRole(activeOrg?.role);
    const contentText = broadcastMode ? `[ADMIN MILESTONE] ${newDiscussionText.trim()}` : newDiscussionText.trim();
    const targetReport = reportsList.find(
      (r) => r.id === selectedReportId || r.reportId === selectedReportId,
    ) || reportsList[0];
    const targetReportId = targetReport?.id || selectedReportId || "";
    const targetReportUuid = targetReport?.uuid;
    const apiReportId = targetReportUuid || targetReportId;
    if (!targetReportId) return;

    try {
      if (!currentOrgId || !targetReport?.programSlug) throw new Error("Report encryption scope is unavailable.");
      const reportTargets = await fetchDiscussionEncryptionTargets(apiReportId, currentOrgId);
      const keyringResponse = await fetch(`/api/v1/programs/${encodeURIComponent(targetReport.programSlug)}/pgp-key.asc`);
      if (!keyringResponse.ok) throw new Error(`Could not load program encryption keys (${keyringResponse.status}).`);
      const keyring = parseProgramKeyringArmor(await keyringResponse.text());
      if (!keyring.publicKeys.length || !keyring.recipientSetVersion) throw new Error("Program encryption keyring is incomplete.");
      const recipientKeys = [...keyring.publicKeys];
      if (discussionLane === "RESEARCHER_ORG") {
        if (!reportTargets.guestPublicKey) throw new Error("This report has no guest encryption key for researcher-lane replies.");
        recipientKeys.push(reportTargets.guestPublicKey);
      }
      const encrypted = await encryptForRecipients({ plaintext: contentText, recipientPublicKeysArmored: recipientKeys });
      const savedMsg = await postServerDiscussion(apiReportId, {
        content: encrypted.armored,
        recipientSetVersion: keyring.recipientSetVersion,
        lane: discussionLane,
        userId: user?.id,
      });
      const normalized = {
        ...savedMsg,
        reportId: targetReportId,
        reportUuid: targetReportUuid || (savedMsg as DiscussionMessageItem & { reportUuid?: string }).reportUuid,
      };
      setDiscussions((prev) => {
        const updated = [...prev, normalized];
        saveDiscussions(updated, currentOrgId);
        return updated;
      });
      setNewDiscussionText("");
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Discussion message was not saved.");
    }
  };

  const handleDeleteDiscussion = (msgId: string) => {
    const currentName = user?.fullName || "Sarah Chen";
    setDiscussions((prev) => {
      const updated = prev.filter((d) => d.id !== msgId || d.senderName !== currentName);
      saveDiscussions(updated, currentOrgId);
      return updated;
    });
  };

  const handleVerifyGitHubCommit = async (tokenOverride?: string) => {
    setVerifyingCommit(true);
    setCommitError(null);
    setRemediationFeedback(null);
    const res = await executeGitHubCommitVerification({ repoName, commitSha, targetBranch, tokenOverride, organizationId: currentOrgId });
    setCommitVerified(res.verified);
    if (res.data) setVerifiedCommitData(res.data);
    if (res.error) setCommitError(res.error);
    setRemediationFeedback(res.feedback);
    setVerifyingCommit(false);
  };

  const handleAssignDefender = async (defender: TriageMemberItem) => {
    try {
      const res = await assignReportDefenderApi(selectedReportId, {
        defenderId: defender.userId,
        defenderEmail: defender.email,
        defenderName: defender.name,
      });
      if (res?.success) {
        setReportsList((prev) => {
          const updated = prev.map((r) =>
            r.id === selectedReportId
              ? {
                  ...r,
                  assignedDefender: defender.name,
                  assignedDefenderId: defender.userId,
                  assignedDefenderEmail: defender.email,
                }
              : r
          );
          saveReports(updated, currentOrgId);
          return updated;
        });
        setRemediationFeedback(`Report successfully assigned to ${defender.name} (${formatRole(defender.role)}).`);
      }
    } catch (err: unknown) {
      setRemediationFeedback(`Failed to assign defender: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleRequestRetest = async () => {
    if (!deploymentEnv || !deployedAt) {
      setRemediationFeedback("Deployment environment and timestamp are required before requesting retest per FR-6.1c.");
      return;
    }
    const apiReportId = activeReport?.uuid || selectedReportId;
    try {
      const saved = await postServerRemediation(apiReportId, {
        attemptNo: remediationAttempt,
        status: "DEPLOYED",
        commitSha,
        targetBranch,
        deploymentEnv,
        deployedVersion,
      });
      if (!saved) throw new Error("The deployment record was not saved by the server.");
      const transitioned = await transitionServerReportState(apiReportId, "RETEST_PENDING", {
        remediationRecordId: String(saved.id || ""),
      });
      setRemediationState("RETEST_PENDING");
      setRemediationFeedback("Retest requested and recorded by the server. The researcher must respond from the guest tracking page.");
      if (typeof transitioned.stateVersion === "number") {
        setReportsList((prev) => prev.map((report) => report.uuid === apiReportId ? { ...report, stateVersion: transitioned.stateVersion as number } : report));
      }
    } catch (error) {
      setRemediationFeedback(`Could not request retest: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const handleCancelProposedFix = async () => {
    const apiReportId = activeReport?.uuid || selectedReportId;
    const next = remediationAttempt + 1;
    try {
      await postServerRemediation(apiReportId, { attemptNo: next, status: "SUPERSEDED" });
      await transitionServerReportState(apiReportId, "ACCEPTED");
      setRemediationState("ACCEPTED");
      setRemediationAttempt(next);
      setCommitVerified(false);
      setRemediationFeedback(`Proposed fix superseded by the audited server transition. Next attempt: #${next}.`);
    } catch (error) {
      setRemediationFeedback(`Could not cancel proposed fix: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const handleCopyReportId = () => {
    navigator.clipboard.writeText(selectedReportId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleIngestReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intakeTitle.trim()) return;
    setIntakeFeedback("Internal report entry is disabled until it can use the encrypted intake contract. Submit through the program’s public encrypted intake page.");
  };

  // FR-7.2 / FR-7.4: internal verification is a formal, audited transition bound to the deployed
  // remediation attempt. Notes are Class B: encrypted here for the program keyring and the researcher.
  const handleConfirmInternalVerification = async (att: InternalVerificationAttestation) => {
    const apiReportId = activeReport?.uuid || selectedReportId;
    if (!currentOrgId || !activeReport?.programSlug) throw new Error("Report encryption scope is unavailable.");
    const remediation = await fetchServerRemediation(apiReportId);
    if (!remediation || remediation.status !== "DEPLOYED" || typeof remediation.id !== "string") {
      throw new Error("There is no deployed fix attempt awaiting verification on this report.");
    }
    const targets = await fetchDiscussionEncryptionTargets(apiReportId, currentOrgId);
    const keyringResponse = await fetch(`/api/v1/programs/${encodeURIComponent(activeReport.programSlug)}/pgp-key.asc`);
    if (!keyringResponse.ok) throw new Error(`Could not load program encryption keys (${keyringResponse.status}).`);
    const keyring = parseProgramKeyringArmor(await keyringResponse.text());
    if (!keyring.publicKeys.length) throw new Error("Program encryption keyring is incomplete.");
    const recipients = targets.guestPublicKey ? [...keyring.publicKeys, targets.guestPublicKey] : [...keyring.publicKeys];
    const plaintext = [
      `Outcome: ${att.outcome}`,
      `Verified by: ${att.testerName}`,
      `Environment: ${att.environment}`,
      `Verifier wrote or reviewed the fix: ${att.verifierAuthoredFix ? "yes" : "no"}`,
      "",
      att.notes,
      ...(att.evidenceLog.trim() ? ["", "Evidence:", att.evidenceLog] : []),
    ].join("\n");
    const encrypted = await encryptForRecipients({ plaintext, recipientPublicKeysArmored: recipients });
    const pass = att.outcome === "PASS";
    const result = await transitionServerReportState(apiReportId, pass ? "VERIFIED_INTERNAL" : "ACCEPTED", {
      remediationRecordId: remediation.id,
      verificationNotesCiphertext: encrypted.armored,
      ...(pass ? { verifierAuthoredFix: att.verifierAuthoredFix } : {}),
    });
    setRemediationState(pass ? "VERIFIED_RESEARCHER" : "ACCEPTED");
    if (!pass) setRemediationAttempt((n) => n + 1);
    setRemediationFeedback(
      pass
        ? "Internal verification recorded by the server. The report is closed as verified internally."
        : "Failed verification recorded. The report is back in Accepted for a new fix attempt.",
    );
    setReportsList((prev) =>
      prev.map((r) =>
        r.uuid === apiReportId || r.id === selectedReportId
          ? { ...r, status: pass ? ("Resolved" as const) : r.status, stateVersion: typeof result.stateVersion === "number" ? result.stateVersion : r.stateVersion, updatedAt: "Just now" }
          : r,
      ),
    );
  };

  const handleIntakeSeverityChange = (sev: "Critical" | "High" | "Medium" | "Low") => {
    setIntakeSeverity(sev);
    setIntakeCvss(sev === "Critical" ? 9.8 : sev === "High" ? 7.8 : sev === "Medium" ? 6.5 : 3.1);
  };

  if (loading) {
    return (
      <Box style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--canvas-bg)" }}>
        <Stack align="center" gap="sm">
          <Loader size="md" color="teal" />
          <Text size="sm" c="dimmed">Loading authenticated security workspace...</Text>
        </Stack>
      </Box>
    );
  }

  const reportDiscussions = discussions.filter((d) => {
    const matchesReport =
      d.reportId === selectedReportId ||
      (activeReport && (d.reportId === activeReport.id || d.reportId === activeReport.reportId || d.reportId === activeReport.uuid));
    return matchesReport && d.lane === discussionLane;
  });

  return (
    <Box
      className="workspace-shell"
      style={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        backgroundColor: "var(--canvas-bg)",
        fontFamily: "var(--font-sans)",
      }}
    >
      {/* Top Application Header */}
      <WorkspaceHeader
        viewMode={viewMode}
        setViewMode={setViewMode}
        selectedReportId={selectedReportId}
        activeOrg={activeOrg}
        user={user}
        setMobileMenuOpen={setMobileNavOpened}
        setSelectedReportId={setSelectedReportId}
        selectedProgramSlug={selectedProgramSlug}
        onSelectProgramSlug={setSelectedProgramSlug}
        activeReportStatus={activeReport?.status}
        reportsList={reportsList}
        programsList={programsList}
        discussions={discussions}
        triageMembers={triageMembers}
      />

      {/* Main Workspace Workspace Layout */}
      <Box style={{ display: "flex", flex: 1, minHeight: 0 }}>
        {/* Responsive Sidebar Navigation */}
        <WorkspaceSidebar
          viewMode={viewMode}
          setViewMode={setViewMode}
          sidebarCollapsed={sidebarCollapsed}
          setSidebarCollapsed={setSidebarCollapsed}
          mobileMenuOpen={mobileNavOpened}
          setMobileMenuOpen={setMobileNavOpened}
          activeOrg={activeOrg}
          memberships={memberships}
          setActiveOrgId={(id) => {
            setActiveOrgId(id);
            if (typeof window !== "undefined" && user?.id) {
              localStorage.setItem(`bbt_active_org_${user.id}`, id);
            }
          }}
          setModalOpen={setModalOpen}
          user={user}
          handleLogout={handleLogout}
          loggingOut={loggingOut}
          programsList={programsList}
          reportsList={reportsList}
          triageMembers={triageMembers}
          discussions={discussions}
          onOpenMasterKeyModal={() => setMasterKeyModalOpen(true)}
          onSelectProgramSlug={setSelectedProgramSlug}
        />

        {/* Dynamic Viewport Container */}
        <WorkspaceViewport
          viewMode={viewMode}
          setViewMode={setViewMode}
          activeOrg={activeOrg}
          memberships={memberships}
          currentOrgId={currentOrgId}
          setActiveOrgId={setActiveOrgId}
          user={user}
          programsList={programsList}
          reportsList={reportsList}
          triageMembers={triageMembers}
          discussions={discussions}
          reportDiscussions={reportDiscussions}
          activeReport={activeReport}
          selectedProgramSlug={selectedProgramSlug}
          setSelectedProgramSlug={setSelectedProgramSlug}
          setIntakeProgramSlug={setIntakeProgramSlug}
          selectedReportId={selectedReportId}
          setSelectedReportId={setSelectedReportId}
          reportFilter={reportFilter}
          setReportFilter={setReportFilter}
          intakeFeedback={intakeFeedback}
          setIntakeFeedback={setIntakeFeedback}
          setIntakeModalOpen={setIntakeModalOpen}
          setCreateProgOpen={setCreateProgOpen}
          setInviteMemberOpen={setInviteMemberOpen}
          setModalOpen={setModalOpen}
          setVerifiedModalOpen={setVerifiedModalOpen}
          memberActionSuccess={memberActionSuccess}
          setMemberActionSuccess={setMemberActionSuccess}
          setRemoveMemberTarget={setRemoveMemberTarget}
          discussionLane={discussionLane}
          setDiscussionLane={setDiscussionLane}
          threadLocked={threadLocked}
          setThreadLocked={setThreadLocked}
          newDiscussionText={newDiscussionText}
          setNewDiscussionText={setNewDiscussionText}
          onPostDiscussionMessage={handlePostDiscussionMessage}
          onDeleteDiscussion={handleDeleteDiscussion}
          copiedId={copiedId}
          onCopyReportId={handleCopyReportId}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          socketLatency={socketLatency}
          showRawOpenPgpArmor={showRawOpenPgpArmor}
          setShowRawOpenPgpArmor={setShowRawOpenPgpArmor}
          onAssignDefender={handleAssignDefender}
          remediationProps={{
            currentOrgId,
            remediationFeedback,
            onClearRemediationFeedback: () => setRemediationFeedback(null),
            remediationAttempt,
            remediationState,
            deploymentEnv,
            onDeploymentEnvChange: setDeploymentEnv,
            deployedVersion,
            onDeployedVersionChange: setDeployedVersion,
            deployedAt,
            onDeployedAtChange: setDeployedAt,
            repoName,
            onRepoNameChange: setRepoName,
            commitSha,
            onCommitShaChange: (sha) => {
              setCommitSha(sha);
              setCommitVerified(false);
            },
            targetBranch,
            onTargetBranchChange: setTargetBranch,
            verifyingCommit,
            commitVerified,
            verifiedCommitData,
            commitError,
            onClearCommitError: () => setCommitError(null),
            onVerifyGitHubCommit: handleVerifyGitHubCommit,
            onRequestRetest: handleRequestRetest,
            onCancelProposedFix: handleCancelProposedFix,
            onProposeNewFix: () => {
              setRemediationState("FIX_PROPOSED");
              setRemediationFeedback(`Created new Remediation Record for Attempt #${remediationAttempt}. Propose candidate commit or configuration snapshot.`);
            },
            onSaveConfigSnapshot: async ({ configHash, configArtifactCiphertext, remediationNotesCiphertext }) => {
              const targetReportId = activeReport?.uuid || selectedReportId;
              if (!targetReportId) return;
              const saved = await postServerRemediation(targetReportId, { attemptNo: remediationAttempt, status: "PROPOSED", evidenceType: "CONFIG_INFRASTRUCTURE", configHash, configArtifactCiphertext, remediationNotesCiphertext, deploymentEnv, deployedVersion: deployedVersion || "config-patch" });
              if (!saved) throw new Error("Server rejected or failed to persist configuration snapshot.");
              setRemediationState("FIX_PROPOSED");
              setRemediationFeedback(`Saved FR-6.3 Configuration Snapshot (SHA-256 ${configHash.slice(0, 12)}…) for Attempt #${remediationAttempt}.`);
            },
          }}
        />
      </Box>

      {/* Global Dialog Modals Container */}
      <WorkspaceModalsContainer
        modalOpen={modalOpen}
        onCloseWorkspaceModal={() => setModalOpen(false)}
        handleCreateWorkspace={handleCreateWorkspace}
        createError={createError}
        newOrgName={newOrgName}
        onNewOrgNameChange={setNewOrgName}
        newSlug={newSlug}
        onNewSlugChange={setNewSlug}
        newDomain={newDomain}
        onNewDomainChange={setNewDomain}
        creating={creating}
        createProgOpen={createProgOpen}
        onCloseCreateProg={() => setCreateProgOpen(false)}
        handleCreateProgram={handleCreateProgram}
        newProgName={newProgName}
        onNewProgNameChange={setNewProgName}
        newProgSlug={newProgSlug}
        onNewProgSlugChange={setNewProgSlug}
        newProgVisibility={newProgVisibility}
        onNewProgVisibilityChange={setNewProgVisibility}
        newProgScope={newProgScope}
        onNewProgScopeChange={setNewProgScope}
        inviteMemberOpen={inviteMemberOpen}
        onCloseInviteMember={() => setInviteMemberOpen(false)}
        handleInviteMember={handleInviteMember}
        newMemberEmail={newMemberEmail}
        onNewMemberEmailChange={setNewMemberEmail}
        newMemberRole={newMemberRole}
        onNewMemberRoleChange={setNewMemberRole}
        newMemberProgram={newMemberProgram}
        onNewMemberProgramChange={setNewMemberProgram}
        programsList={programsList}
        sendingInvite={sendingInvite}
        lastInviteResult={lastInviteResult}
        onClearLastInviteResult={() => setLastInviteResult(null)}
        verifiedModalOpen={verifiedModalOpen}
        onCloseVerifiedModal={() => setVerifiedModalOpen(false)}
        activeReportTitle={activeReport?.title}
        activeReportId={activeReport?.id}
        onConfirmInternalVerification={handleConfirmInternalVerification}
        removeMemberTarget={removeMemberTarget}
        onCloseRevokeMember={() => setRemoveMemberTarget(null)}
        handleConfirmRemoveMember={handleConfirmRemoveMember}
        removingMember={removingMember}
        intakeModalOpen={intakeModalOpen}
        onCloseIntakeModal={() => setIntakeModalOpen(false)}
        handleIngestReport={handleIngestReport}
        intakeProgramSlug={intakeProgramSlug}
        onIntakeProgramSlugChange={setIntakeProgramSlug}
        intakeTargetAsset={intakeTargetAsset}
        onIntakeTargetAssetChange={setIntakeTargetAsset}
        intakeTitle={intakeTitle}
        onIntakeTitleChange={setIntakeTitle}
        intakeSummary={intakeSummary}
        onIntakeSummaryChange={setIntakeSummary}
        intakeSeverity={intakeSeverity}
        onIntakeSeverityChange={handleIntakeSeverityChange}
        intakeCvss={intakeCvss}
        intakeSubmitting={intakeSubmitting}
        masterKeyModalOpen={masterKeyModalOpen}
        onCloseMasterKeyModal={() => setMasterKeyModalOpen(false)}
        activeOrg={activeOrg}
      />
    </Box>
  );
}
