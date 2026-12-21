"use client";

import type { RemediationPanelState } from "./report/remediation-state";
import React from "react";
import { Box } from "@mantine/core";
import type {
  DiscussionMessageItem,
  Membership,
  ProgramItem,
  ReportItem,
  TriageMemberItem,
  UserProfile,
  ViewMode,
} from "./types";
import type { GitHubCommitData } from "./report/tabs/ReportRemediationTab";
import { GovernanceOverviewView } from "./views/GovernanceOverviewView";
import { WorkspacesDirectoryView } from "./views/WorkspacesDirectoryView";
import { InHouseProgramsView } from "./views/InHouseProgramsView";
import { ReportsQueueView } from "./views/ReportsQueueView";
import { TriageMembersView } from "./views/TriageMembersView";
import { DiscussionsDirectoryView } from "./views/DiscussionsDirectoryView";
import { ReportDetailView } from "./report/ReportDetailView";
import { CvssCalculatorPageView } from "./views/CvssCalculatorPageView";
import type { ReportTransitionResult } from "./report/ReportTriagePanel";
import type { CvssAssessmentResult } from "./report/ReportCvssRescore";

export interface WorkspaceViewportProps {
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
  activeOrg: Membership | undefined;
  memberships: Membership[];
  currentOrgId: string;
  setActiveOrgId: (id: string) => void;
  user: UserProfile | null;
  programsList: ProgramItem[];
  reportsList: ReportItem[];
  triageMembers: TriageMemberItem[];
  discussions: DiscussionMessageItem[];
  reportDiscussions: DiscussionMessageItem[];
  activeReport: ReportItem;
  selectedProgramSlug: string | null;
  setSelectedProgramSlug: (slug: string | null) => void;
  setIntakeProgramSlug: (slug: string) => void;
  selectedReportId: string;
  setSelectedReportId: (id: string) => void;
  reportFilter: "all" | "retest" | "resolved";
  setReportFilter: (f: "all" | "retest" | "resolved") => void;
  intakeFeedback: string | null;
  setIntakeFeedback: (v: string | null) => void;
  setIntakeModalOpen: (open: boolean) => void;
  setCreateProgOpen: (open: boolean) => void;
  setInviteMemberOpen: (open: boolean) => void;
  setModalOpen: (open: boolean) => void;
  setVerifiedModalOpen: (open: boolean) => void;
  memberActionSuccess: string | null;
  setMemberActionSuccess: (v: string | null) => void;
  setRemoveMemberTarget: (m: TriageMemberItem | null) => void;
  discussionLane: "RESEARCHER_ORG" | "REVIEWER_INTERNAL";
  setDiscussionLane: (l: "RESEARCHER_ORG" | "REVIEWER_INTERNAL") => void;
  threadLocked: boolean;
  setThreadLocked: (locked: boolean) => void;
  newDiscussionText: string;
  setNewDiscussionText: (text: string) => void;
  onPostDiscussionMessage: () => void;
  onDeleteDiscussion: (id: string) => void;
  copiedId: boolean;
  onCopyReportId: () => void;
  activeTab: string | null;
  setActiveTab: (t: string | null) => void;
  socketLatency: number;
  showRawOpenPgpArmor: boolean;
  setShowRawOpenPgpArmor: (show: boolean) => void;
  onAssignDefender: (d: TriageMemberItem) => void;
  /** Real organization id for encrypted triage decisions; null until the session resolves. */
  triageOrganizationId: string | null;
  isOrgOwner: boolean;
  onReportTransitioned: (result: ReportTransitionResult) => void;
  onReportRescored: (result: CvssAssessmentResult) => void;
  remediationProps: {
    currentOrgId: string;
    remediationFeedback: string | null;
    onClearRemediationFeedback: () => void;
    remediationAttempt: number;
    remediationState: RemediationPanelState;
    retestTimeoutDue?: string | null;
    deploymentEnv: string;
    onDeploymentEnvChange: (v: string) => void;
    deployedVersion: string;
    onDeployedVersionChange: (v: string) => void;
    repoName: string;
    onRepoNameChange: (v: string) => void;
    commitSha: string;
    onCommitShaChange: (sha: string) => void;
    targetBranch: string;
    onTargetBranchChange: (v: string) => void;
    verifyingCommit: boolean;
    commitVerified: boolean;
    verifiedCommitData: GitHubCommitData | null;
    commitError: string | null;
    onClearCommitError: () => void;
    onVerifyGitHubCommit: (tokenOverride?: string) => void;
    onRequestRetest: () => void;
    onCancelProposedFix: () => void;
    onProposeNewFix: () => void;
    onSaveConfigSnapshot?: (payload: {
      configHash: string;
      configArtifactCiphertext: string;
      remediationNotesCiphertext?: string;
    }) => Promise<void> | void;
  };
}

export function WorkspaceViewport(props: WorkspaceViewportProps) {
  const {
    viewMode, setViewMode, activeOrg, memberships, currentOrgId, setActiveOrgId, user,
    programsList, reportsList, triageMembers, discussions, reportDiscussions, activeReport,
    selectedProgramSlug, setSelectedProgramSlug, setIntakeProgramSlug, selectedReportId,
    setSelectedReportId, reportFilter, setReportFilter, intakeFeedback, setIntakeFeedback,
    setIntakeModalOpen, setCreateProgOpen, setInviteMemberOpen, setModalOpen, setVerifiedModalOpen,
    memberActionSuccess, setMemberActionSuccess, setRemoveMemberTarget, discussionLane,
    setDiscussionLane, threadLocked, setThreadLocked, newDiscussionText, setNewDiscussionText,
    onPostDiscussionMessage, onDeleteDiscussion, copiedId, onCopyReportId, activeTab, setActiveTab,
    socketLatency, showRawOpenPgpArmor,
    setShowRawOpenPgpArmor, onAssignDefender, remediationProps,
    triageOrganizationId, isOrgOwner, onReportTransitioned, onReportRescored,
  } = props;

  return (
    <Box style={{ flex: 1, minWidth: 0, overflowY: "auto" }}>
      {viewMode === "dashboard" && (
        <GovernanceOverviewView
          activeOrg={activeOrg}
          programsList={programsList}
          reportsList={reportsList}
          triageMembers={triageMembers}
          setCreateProgOpen={setCreateProgOpen}
          setInviteMemberOpen={setInviteMemberOpen}
          setViewMode={setViewMode}
          onSelectProgramReports={(slug) => { setSelectedProgramSlug(slug); setIntakeProgramSlug(slug); setViewMode("reports"); }}
          onInspectReport={(reportId) => { setSelectedReportId(reportId); setViewMode("report"); }}
        />
      )}

      {viewMode === "workspaces" && (
        <WorkspacesDirectoryView
          memberships={memberships}
          activeOrgId={currentOrgId}
          onSelectWorkspace={(id) => {
            setActiveOrgId(id);
            if (typeof window !== "undefined" && user?.id) localStorage.setItem(`bbt_active_org_${user.id}`, id);
            setViewMode("dashboard");
          }}
          onOpenCreateModal={() => setModalOpen(true)}
          userEmail={user?.email}
        />
      )}

      {viewMode === "programs" && (
        <InHouseProgramsView
          programsList={programsList}
          reportsList={reportsList}
          setCreateProgOpen={setCreateProgOpen}
          setViewMode={setViewMode}
          onSelectProgramReports={(slug) => { setSelectedProgramSlug(slug); setIntakeProgramSlug(slug); setViewMode("reports"); }}
          currentOrgId={currentOrgId}
          currentRole={activeOrg?.role}
        />
      )}

      {viewMode === "reports" && (
        <ReportsQueueView
          reportsList={reportsList}
          programsList={programsList}
          selectedProgramSlug={selectedProgramSlug}
          onSelectProgramSlug={setSelectedProgramSlug}
          reportFilter={reportFilter}
          setReportFilter={(f) => setReportFilter(f as "all" | "retest" | "resolved")}
          intakeFeedback={intakeFeedback}
          setIntakeFeedback={setIntakeFeedback}
          setIntakeModalOpen={setIntakeModalOpen}
          setSelectedReportId={setSelectedReportId}
          setViewMode={setViewMode}
          currentUserEmail={user?.email}
          currentUserName={user?.fullName || user?.email?.split("@")[0] || "Workspace member"}
        />
      )}

      {viewMode === "triage-members" && (
        <TriageMembersView
          triageMembers={triageMembers}
          memberActionSuccess={memberActionSuccess}
          onClearMemberActionSuccess={() => setMemberActionSuccess(null)}
          onOpenInviteModal={() => setInviteMemberOpen(true)}
          onSelectRemoveTarget={setRemoveMemberTarget}
        />
      )}

      {viewMode === "discussions" && (
        <DiscussionsDirectoryView
          discussions={discussions}
          discussionLane={discussionLane}
          onDiscussionLaneChange={setDiscussionLane}
          threadLocked={threadLocked}
          onToggleThreadLocked={() => setThreadLocked(!threadLocked)}
          newDiscussionText={newDiscussionText}
          onNewDiscussionTextChange={setNewDiscussionText}
          onPostDiscussionMessage={onPostDiscussionMessage}
          onDeleteDiscussion={onDeleteDiscussion}
          programsList={programsList}
          reportsList={reportsList}
          currentReportId={selectedReportId}
          onSelectReportId={setSelectedReportId}
          currentUserName={user?.fullName || user?.email?.split("@")[0] || "Workspace member"}
        />
      )}

      {viewMode === "cvss-calculator" && <CvssCalculatorPageView />}

      {viewMode === "report" && (
        <ReportDetailView
          activeReport={activeReport}
          reportsList={reportsList}
          selectedReportId={selectedReportId}
          onSelectReportId={setSelectedReportId}
          onBackToReports={() => setViewMode("reports")}
          copiedId={copiedId}
          onCopyReportId={onCopyReportId}
          onOpenVerifiedModal={() => setVerifiedModalOpen(true)}
          onOpenCreateProgModal={() => setCreateProgOpen(true)}
          onOpenInviteMemberModal={() => setInviteMemberOpen(true)}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          reportDiscussions={reportDiscussions}
          discussionLane={discussionLane}
          onDiscussionLaneChange={setDiscussionLane}
          socketLatency={socketLatency}
          newDiscussionText={newDiscussionText}
          onNewDiscussionTextChange={setNewDiscussionText}
          onPostDiscussionMessage={onPostDiscussionMessage}
          remediationProps={remediationProps}
          showRawOpenPgpArmor={showRawOpenPgpArmor}
          onToggleShowRawOpenPgpArmor={() => setShowRawOpenPgpArmor(!showRawOpenPgpArmor)}
          triageMembers={triageMembers}
          onAssignDefender={onAssignDefender}
          organizationId={triageOrganizationId}
          isOwner={isOrgOwner}
          onReportTransitioned={onReportTransitioned}
          onReportRescored={onReportRescored}
        />
      )}
    </Box>
  );
}
