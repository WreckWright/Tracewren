"use client";

import React from "react";
import { CreateWorkspaceModal } from "./CreateWorkspaceModal";
import { CreateProgramModal } from "./CreateProgramModal";
import { InviteMemberModal } from "./InviteMemberModal";
import type { MemberInviteResponse } from "../workspace-actions";
import type { OffboardResult } from "../storage";
import { RecordInternalVerificationModal, type InternalVerificationAttestation } from "./RecordInternalVerificationModal";
import { RevokeMemberModal } from "./RevokeMemberModal";
import { IngestReportModal } from "./IngestReportModal";
import { MasterRecoveryKeyModal } from "./MasterRecoveryKeyModal";
import { Membership, ProgramItem, TriageMemberItem } from "../types";

export interface WorkspaceModalsContainerProps {
  // Create Workspace
  modalOpen: boolean;
  onCloseWorkspaceModal: () => void;
  handleCreateWorkspace: (e: React.FormEvent) => void;
  createError: string | null;
  newOrgName: string;
  onNewOrgNameChange: (v: string) => void;
  newSlug: string;
  onNewSlugChange: (v: string) => void;
  newDomain: string;
  onNewDomainChange: (v: string) => void;
  creating: boolean;

  // Active organization for the self-contained admin modals
  organizationId: string;

  // Create Program
  createProgOpen: boolean;
  onCloseCreateProg: () => void;
  onProgramCreated: (program: ProgramItem) => void;

  // Invite Member
  inviteMemberOpen: boolean;
  onCloseInviteMember: () => void;
  programsList: ProgramItem[];
  onMemberInvited: (result: MemberInviteResponse, email: string) => void;

  // Record Internal Verification
  verifiedModalOpen: boolean;
  onCloseVerifiedModal: () => void;
  activeReportTitle?: string;
  activeReportId?: string;
  onConfirmInternalVerification?: (attestation: InternalVerificationAttestation) => Promise<void>;

  // Revoke Member
  removeMemberTarget: TriageMemberItem | null;
  onCloseRevokeMember: () => void;
  onMemberRemoved: (member: TriageMemberItem, result: OffboardResult) => void;

  // Ingest Report
  intakeModalOpen: boolean;
  onCloseIntakeModal: () => void;
  handleIngestReport: (e: React.FormEvent) => void;
  intakeProgramSlug: string;
  onIntakeProgramSlugChange: (v: string) => void;
  intakeTargetAsset: string;
  onIntakeTargetAssetChange: (v: string) => void;
  intakeTitle: string;
  onIntakeTitleChange: (v: string) => void;
  intakeSummary: string;
  onIntakeSummaryChange: (v: string) => void;
  intakeSeverity: "Critical" | "High" | "Medium" | "Low";
  onIntakeSeverityChange: (sev: "Critical" | "High" | "Medium" | "Low") => void;
  intakeCvss: number;
  intakeSubmitting: boolean;

  // Master Recovery Key
  masterKeyModalOpen: boolean;
  onCloseMasterKeyModal: () => void;
  activeOrg?: Membership;
}

export function WorkspaceModalsContainer(props: WorkspaceModalsContainerProps) {
  return (
    <>
      <CreateWorkspaceModal
        opened={props.modalOpen}
        onClose={props.onCloseWorkspaceModal}
        onSubmit={props.handleCreateWorkspace}
        createError={props.createError}
        newOrgName={props.newOrgName}
        onNewOrgNameChange={props.onNewOrgNameChange}
        newSlug={props.newSlug}
        onNewSlugChange={props.onNewSlugChange}
        newDomain={props.newDomain}
        onNewDomainChange={props.onNewDomainChange}
        creating={props.creating}
      />

      <CreateProgramModal
        opened={props.createProgOpen}
        onClose={props.onCloseCreateProg}
        organizationId={props.organizationId}
        onCreated={props.onProgramCreated}
      />

      <InviteMemberModal
        opened={props.inviteMemberOpen}
        onClose={props.onCloseInviteMember}
        organizationId={props.organizationId}
        programsList={props.programsList}
        onInvited={props.onMemberInvited}
      />

      <RecordInternalVerificationModal
        opened={props.verifiedModalOpen}
        onClose={props.onCloseVerifiedModal}
        reportTitle={props.activeReportTitle}
        reportId={props.activeReportId}
        onConfirm={props.onConfirmInternalVerification}
      />

      <RevokeMemberModal
        removeMemberTarget={props.removeMemberTarget}
        organizationId={props.organizationId}
        onClose={props.onCloseRevokeMember}
        onRemoved={props.onMemberRemoved}
      />

      <IngestReportModal
        opened={props.intakeModalOpen}
        onClose={props.onCloseIntakeModal}
        onSubmit={props.handleIngestReport}
        programsList={props.programsList}
        intakeProgramSlug={props.intakeProgramSlug}
        onIntakeProgramSlugChange={props.onIntakeProgramSlugChange}
        intakeTargetAsset={props.intakeTargetAsset}
        onIntakeTargetAssetChange={props.onIntakeTargetAssetChange}
        intakeTitle={props.intakeTitle}
        onIntakeTitleChange={props.onIntakeTitleChange}
        intakeSummary={props.intakeSummary}
        onIntakeSummaryChange={props.onIntakeSummaryChange}
        intakeSeverity={props.intakeSeverity}
        onIntakeSeverityChange={props.onIntakeSeverityChange}
        intakeCvss={props.intakeCvss}
        intakeSubmitting={props.intakeSubmitting}
      />

      <MasterRecoveryKeyModal
        opened={props.masterKeyModalOpen}
        onClose={props.onCloseMasterKeyModal}
        activeOrg={props.activeOrg}
      />
    </>
  );
}
