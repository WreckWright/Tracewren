import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActorType, MembershipRole, Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { computeOpenPgpV6FingerprintFromArmor } from './keys.service.js';
import { RewrapReportDto, RotateRecoveryKeyDto } from './dto/key-lifecycle.dto.js';

@Injectable()
export class KeyLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private async runWithTenant<T>(
    organizationId: string,
    fn: (tx: PrismaService) => Promise<T>,
  ): Promise<T> {
    return this.prisma.withTenantContext(organizationId, (tx) =>
      fn(tx as unknown as PrismaService),
    );
  }

  /**
   * FR-3.7: Offboards a program defender, increments `recipientSetVersion`, revokes their
   * `ReportRecipient` access across the program's reports, and records an immutable audit event.
   */
  async offboardProgramDefender(
    organizationId: string,
    programId: string,
    defenderId: string,
    actorUserId: string,
    actorRole?: MembershipRole | string,
  ) {
    if (actorRole !== MembershipRole.ORG_OWNER && actorRole !== MembershipRole.ORG_ADMIN) {
      throw new ForbiddenException('Only ORG_OWNER or ORG_ADMIN may offboard a program defender.');
    }

    return this.runWithTenant(organizationId, async (tx) => {
      const defender = await tx.programDefender.findFirst({
        where: { id: defenderId, programId, organizationId, isActive: true },
        select: {
          id: true,
          userId: true,
          programId: true,
        } satisfies Prisma.ProgramDefenderSelect,
      });
      if (!defender) {
        throw new NotFoundException(`Active defender '${defenderId}' not found in program '${programId}'.`);
      }

      const revokedAt = new Date();
      await tx.programDefender.update({
        where: { id: defender.id },
        data: { isActive: false, revokedAt },
      });

      const updatedProgram = await tx.program.update({
        where: { id: programId },
        data: { recipientSetVersion: { increment: 1 } },
        select: { id: true, recipientSetVersion: true } satisfies Prisma.ProgramSelect,
      });

      const affectedReports = await tx.report.findMany({
        where: { programId, organizationId },
        select: {
          id: true,
          stateVersion: true,
          messages: { select: { id: true } },
          attachments: { select: { id: true } },
          cvssHistory: { select: { id: true } },
          remediations: { select: { id: true } },
        },
      });
      const affectedReportIds = affectedReports.map((r) => r.id);
      const rewrapManifest = affectedReports.map((r) => ({
        reportId: r.id,
        stateVersion: r.stateVersion,
        targetRecipientSetVersion: updatedProgram.recipientSetVersion,
        inventory: {
          messageIds: (r.messages ?? []).map((m) => m.id),
          attachmentIds: (r.attachments ?? []).map((a) => a.id),
          cvssHistoryIds: (r.cvssHistory ?? []).map((c) => c.id),
          remediationIds: (r.remediations ?? []).map((rem) => rem.id),
        },
      }));

      let removedRecipients = 0;
      if (affectedReportIds.length > 0) {
        const deleted = await tx.reportRecipient.deleteMany({
          where: {
            reportId: { in: affectedReportIds },
            userId: defender.userId,
          },
        });
        removedRecipients = deleted.count;
      }

      await this.auditService.appendEvent(
        {
          organizationId,
          organizationSlug: organizationId,
          actorType: ActorType.DEFENDER,
          actorUserId,
          action: 'DEFENDER_OFFBOARDED',
          targetEntityType: 'PROGRAM_DEFENDER',
          targetEntityId: defender.id,
        },
        tx as unknown as Prisma.TransactionClient,
      );

      return {
        success: true,
        programId,
        defenderId: defender.id,
        offboardedUserId: defender.userId,
        recipientSetVersion: updatedProgram.recipientSetVersion,
        removedRecipients,
        affectedReportIds,
        rewrapRequired: affectedReportIds.length > 0,
        rewrapManifest,
      };
    });
  }

  /**
   * FR-3.8: Rotates the program's offline Master Recovery Public Key (ORG_OWNER + Step-Up MFA),
   * strictly validating RFC 9580 v6 packet structure and incrementing `recipientSetVersion`.
   */
  async rotateProgramRecoveryKey(
    organizationId: string,
    programId: string,
    actorUserId: string,
    actorRole: MembershipRole | string | undefined,
    dto: RotateRecoveryKeyDto,
  ) {
    if (actorRole !== MembershipRole.ORG_OWNER) {
      throw new ForbiddenException('Only ORG_OWNER may rotate the program Master Recovery Public Key (FR-3.8).');
    }

    const derivedFingerprint = computeOpenPgpV6FingerprintFromArmor(dto.newRecoveryPublicKeyArmor);
    if (dto.expectedFingerprint && dto.expectedFingerprint.toLowerCase() !== derivedFingerprint) {
      throw new BadRequestException(
        'Supplied expectedFingerprint does not match the RFC 9580 v6 fingerprint derived from the armored key.',
      );
    }

    return this.runWithTenant(organizationId, async (tx) => {
      const program = await tx.program.findFirst({
        where: { id: programId, organizationId },
        select: { id: true, recipientSetVersion: true } satisfies Prisma.ProgramSelect,
      });
      if (!program) {
        throw new NotFoundException(`Program '${programId}' not found in organization.`);
      }

      const updated = await tx.program.update({
        where: { id: program.id },
        data: {
          recoveryPublicKey: dto.newRecoveryPublicKeyArmor.trim(),
          recipientSetVersion: { increment: 1 },
        },
        select: {
          id: true,
          slug: true,
          recipientSetVersion: true,
        } satisfies Prisma.ProgramSelect,
      });

      await this.auditService.appendEvent(
        {
          organizationId,
          organizationSlug: updated.slug || organizationId,
          actorType: ActorType.DEFENDER,
          actorUserId,
          action: 'RECOVERY_KEY_ROTATED',
          targetEntityType: 'PROGRAM',
          targetEntityId: updated.id,
          evidencePayloadSha256: derivedFingerprint,
        },
        tx as unknown as Prisma.TransactionClient,
      );

      return {
        success: true,
        programId: updated.id,
        recoveryKeyFingerprint: derivedFingerprint,
        recipientSetVersion: updated.recipientSetVersion,
      };
    });
  }

  /**
   * FR-3.7 / FR-3.8: Persists client-re-wrapped OpenPGP v6 ciphertexts and updated `ReportRecipient`
   * bindings after defender offboarding or recovery key rotation.
   */
  async rewrapReportKeys(
    organizationId: string,
    reportId: string,
    actorUserId: string,
    actorRole: MembershipRole | string | undefined,
    dto: RewrapReportDto,
  ) {
    if (
      actorRole !== MembershipRole.ORG_OWNER &&
      actorRole !== MembershipRole.ORG_ADMIN &&
      actorRole !== MembershipRole.ORG_DEFENDER
    ) {
      throw new ForbiddenException('Active defender or admin membership is required to re-wrap report keys.');
    }

    if (!dto.encryptedPayload.trim().startsWith('-----BEGIN PGP MESSAGE-----')) {
      throw new BadRequestException('Re-wrapped report payload must be an ASCII-armored OpenPGP message.');
    }
    if (!dto.recipients || dto.recipients.length === 0) {
      throw new BadRequestException('At least one active recipient key binding is required.');
    }

    return this.runWithTenant(organizationId, async (tx) => {
      const report = await tx.report.findFirst({
        where: { id: reportId, organizationId },
        select: {
          id: true,
          programId: true,
          stateVersion: true,
          messages: { select: { id: true } },
          attachments: { select: { id: true } },
          cvssHistory: { select: { id: true } },
          remediations: { select: { id: true } },
        } satisfies Prisma.ReportSelect,
      });
      if (!report) {
        throw new NotFoundException(`Report '${reportId}' not found.`);
      }

      const program = await tx.program.findFirst({
        where: { id: report.programId, organizationId },
        select: {
          id: true,
          recipientSetVersion: true,
          defenders: {
            where: { isActive: true },
            select: { userId: true },
          },
        },
      });
      if (!program) {
        throw new NotFoundException('Parent program not found.');
      }
      if (dto.targetRecipientSetVersion !== program.recipientSetVersion) {
        throw new ConflictException(
          `Stale recipientSetVersion: expected ${program.recipientSetVersion}, received ${dto.targetRecipientSetVersion}.`,
        );
      }

      const requireExactInventory = <T extends { id: string }>(
        label: string,
        expectedIds: string[],
        submitted: T[] | undefined,
      ): T[] => {
        const supplied = submitted ?? [];
        const expected = new Set(expectedIds);
        const received = new Set(supplied.map((row) => row.id));
        if (
          received.size !== supplied.length ||
          received.size !== expected.size ||
          [...expected].some((id) => !received.has(id))
        ) {
          throw new ConflictException(`Incomplete or stale re-wrap inventory for ${label}.`);
        }
        return supplied;
      };
      const rewrappedMessages = requireExactInventory('messages', report.messages.map((row) => row.id), dto.rewrappedMessages);
      const rewrappedAttachments = requireExactInventory('attachments', report.attachments.map((row) => row.id), dto.rewrappedAttachments);
      const rewrappedCvssHistory = requireExactInventory('CVSS history', report.cvssHistory.map((row) => row.id), dto.rewrappedCvssHistory);
      const rewrappedRemediations = requireExactInventory('remediations', report.remediations.map((row) => row.id), dto.rewrappedRemediations);

      // Ensure no offboarded defender userId is re-inserted into REPORT_RECIPIENT
      const activeDefenderUserIds = new Set((program.defenders ?? []).map((d) => d.userId));
      for (const rec of dto.recipients) {
        if (rec.userId && !activeDefenderUserIds.has(rec.userId)) {
          throw new BadRequestException(
            `Recipient userId '${rec.userId}' is not an active defender of this program.`,
          );
        }
      }

      const updatedReport = await tx.report.update({
        where: { id: report.id },
        data: {
          titleCiphertext: dto.titleCiphertext.trim(),
          encryptedPayload: dto.encryptedPayload.trim(),
          payloadBodySha256: dto.payloadBodySha256.toLowerCase(),
          stateVersion: { increment: 1 },
        },
        select: { id: true, stateVersion: true } satisfies Prisma.ReportSelect,
      });

      await tx.reportRecipient.deleteMany({ where: { reportId: report.id } });
      await tx.reportRecipient.createMany({
        data: dto.recipients.map((rec) => ({
          reportId: report.id,
          userId: rec.userId ?? null,
          keyFingerprint: rec.keyFingerprint.toLowerCase(),
          recipientLane: rec.recipientLane,
          wrappedSessionKey: rec.wrappedSessionKey,
        })),
      });

      let rewrappedMessageCount = 0;
      for (const msg of rewrappedMessages) {
        const res = await tx.discussionMessage.updateMany({
          where: { id: msg.id, reportId: report.id },
          data: {
            encryptedBody: msg.encryptedBody.trim(),
            bodySha256: msg.bodySha256.toLowerCase(),
            reportRecipientVersion: program.recipientSetVersion,
          },
        });
        if (res.count !== 1) throw new ConflictException(`Message ${msg.id} changed during re-wrap.`);
        rewrappedMessageCount += res.count;
      }

      let rewrappedAttachmentCount = 0;
      for (const att of rewrappedAttachments) {
        const res = await tx.attachment.updateMany({
          where: { id: att.id, reportId: report.id },
          data: {
            originalFilenameCiphertext: att.originalFilenameCiphertext.trim(),
            encryptedFileKeyPacket: att.encryptedFileKeyPacket.trim(),
          },
        });
        if (res.count !== 1) throw new ConflictException(`Attachment ${att.id} changed during re-wrap.`);
        rewrappedAttachmentCount += res.count;
      }

      let rewrappedCvssCount = 0;
      for (const cvss of rewrappedCvssHistory) {
        const res = await tx.cvssAssessmentHistory.updateMany({
          where: { id: cvss.id, reportId: report.id },
          data: {
            explanationCiphertext: cvss.explanationCiphertext.trim(),
            internalNotesCiphertext: cvss.internalNotesCiphertext ?? undefined,
          },
        });
        if (res.count !== 1) throw new ConflictException(`CVSS history ${cvss.id} changed during re-wrap.`);
        rewrappedCvssCount += res.count;
      }

      let rewrappedRemediationCount = 0;
      for (const rem of rewrappedRemediations) {
        const res = await tx.remediationRecord.updateMany({
          where: { id: rem.id, reportId: report.id },
          data: {
            configArtifactCiphertext: rem.configArtifactCiphertext ?? undefined,
            remediationNotesCiphertext: rem.remediationNotesCiphertext ?? undefined,
          },
        });
        if (res.count !== 1) throw new ConflictException(`Remediation ${rem.id} changed during re-wrap.`);
        rewrappedRemediationCount += res.count;
      }

      await this.auditService.appendEvent(
        {
          organizationId,
          organizationSlug: organizationId,
          reportId: report.id,
          actorType: ActorType.DEFENDER,
          actorUserId,
          action: 'REPORT_KEY_REWRAPPED',
          targetEntityType: 'REPORT',
          targetEntityId: report.id,
          stateVersion: updatedReport.stateVersion,
          evidencePayloadSha256: dto.payloadBodySha256.toLowerCase(),
        },
        tx as unknown as Prisma.TransactionClient,
      );

      return {
        success: true,
        reportId: report.id,
        recipientSetVersion: program.recipientSetVersion,
        stateVersion: updatedReport.stateVersion,
        recipientCount: dto.recipients.length,
        rewrappedMessageCount,
        versionManifest: {
          reportId: report.id,
          recipientSetVersion: program.recipientSetVersion,
          stateVersion: updatedReport.stateVersion,
          updatedObjects: {
            report: 1,
            messages: rewrappedMessageCount,
            attachments: rewrappedAttachmentCount,
            cvssHistory: rewrappedCvssCount,
            remediations: rewrappedRemediationCount,
          },
        },
      };
    });
  }
}
