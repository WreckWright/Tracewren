import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { ActorType, Prisma, ReportState } from '@prisma/client';
import { PrismaService } from '../database/prisma.service.js';
import { markQuotaPriority0 } from '../database/quota-errors.js';
import { CapacityDeadlinePausedException, runResearcherResponseOrPause, type ResearcherResponseOutcome } from '../database/capacity-pause.js';
import { AuditService } from '../audit/audit.service.js';
import {
  encryptGuestCredentialsToPublicKey,
  parseOpenPgpV6EncryptedMessage,
} from '../crypto/openpgp-envelope.helper.js';
import { verifyGuestDetachedSignature } from '../crypto/guest-signature.helper.js';
import { validateReportTransition } from './report-fsm.js';
import { GuestMutateReportDto, GuestRotateTokenDto } from './dto/guest-mutation.dto.js';

interface GuestReportLookupRow {
  report_id: string;
  organization_id: string;
  organization_slug: string;
  guest_actor_id: string;
  guest_token_hash: string | null;
  guest_public_key: string | null;
  state: string;
  state_version: number;
}

@Injectable()
export class GuestReportsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  private async runWithTenant<T>(
    organizationId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (typeof this.prisma.withTenantContext !== 'function') {
      throw new InternalServerErrorException('Tenant RLS transaction wrapper (withTenantContext) is unavailable.');
    }
    return this.prisma.withTenantContext(organizationId, fn);
  }

  /**
   * Acquires row locks strictly in canonical lock order per SRS FR-1.6f / FR-7.1b:
   * (i) bbt_core.organizations FOR UPDATE -> (ii) bbt_core.reports FOR UPDATE.
   */
  private async acquireCanonicalReportLocks(
    tx: Prisma.TransactionClient,
    organizationId: string,
    reportId: string,
  ): Promise<{ guestTokenHash: string | null }> {
    // A row hidden by RLS or deleted returns zero rows, so FOR UPDATE would silently lock nothing: fail closed.
    const orgRows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM bbt_core.organizations WHERE id = ${organizationId}::uuid FOR UPDATE;`;
    if (!Array.isArray(orgRows) || orgRows.length !== 1) {
      throw new NotFoundException(`Guest report '${reportId}' not found.`);
    }
    const reportRows = await tx.$queryRaw<{ id: string; guest_token_hash: string | null }[]>`SELECT id, guest_token_hash FROM bbt_core.reports WHERE id = ${reportId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE;`;
    if (!Array.isArray(reportRows) || reportRows.length !== 1) {
      throw new NotFoundException(`Guest report '${reportId}' not found.`);
    }
    return { guestTokenHash: reportRows[0].guest_token_hash ?? null };
  }

  /** Guest mutations must be audited in the same transaction (FR-1.6f / FR-8.5b): no audit service, no write. */
  private requireAudit(): AuditService {
    if (!this.auditService) {
      throw new InternalServerErrorException('Audit ledger is unavailable; guest mutation refused.');
    }
    return this.auditService;
  }

  private async lookupGuestReportContext(reportId: string): Promise<GuestReportLookupRow> {
    if (typeof this.prisma.$queryRaw === 'function') {
      const rows = await this.prisma.$queryRaw<GuestReportLookupRow[]>`
        SELECT report_id, organization_id, organization_slug, guest_actor_id, guest_token_hash, guest_public_key, state, state_version
        FROM bbt_core.fn_guest_report_lookup(${reportId}::uuid);
      `;
      if (rows?.[0]) return rows[0];
    }
    throw new NotFoundException(`Guest report '${reportId}' not found.`);
  }

  private assertValidGuestToken(providedToken: string | undefined, expectedHash: string | null): void {
    if (!providedToken?.trim() || !expectedHash) {
      throw new UnauthorizedException('Valid guest access token is required.');
    }
    const providedHash = createHash('sha256').update(providedToken.trim()).digest('hex');
    const a = Buffer.from(providedHash, 'hex');
    const b = Buffer.from(expectedHash, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid guest access token.');
    }
  }

  /**
   * Returns strictly Class A + Class B fields for a guest-owned report (FR-1.2b).
   * Class C fields (riskRationaleCiphertext, REVIEWER_INTERNAL lane, CVSS internal notes) are strictly stripped.
   */
  async getGuestReport(reportId: string, guestToken: string | undefined) {
    const ctx = await this.lookupGuestReportContext(reportId);
    this.assertValidGuestToken(guestToken, ctx.guest_token_hash);

    return this.runWithTenant(ctx.organization_id, async (tx) => {
      const report = await tx.report.findFirst({
        where: { id: reportId, organizationId: ctx.organization_id, guestActorId: ctx.guest_actor_id },
        select: {
          id: true,
          organizationId: true,
          programId: true,
          program: { select: { slug: true } },
          displayId: true,
          guestActorId: true,
          guestPublicKey: true,
          state: true,
          stateVersion: true,
          reportRecipientVersion: true,
          operationalLabel: true,
          assetScope: true,
          cvssVector: true,
          cvssScore: true,
          cvssSuggested: true,
          titleCiphertext: true,
          encryptedPayload: true,
          payloadBodySha256: true,
          rejectionReasonCiphertext: true,
          remediationAttemptNo: true,
          createdAt: true,
          updatedAt: true,
          messages: {
            where: { lane: 'RESEARCHER_ORG' },
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              lane: true,
              senderActorType: true,
              encryptedBody: true,
              createdAt: true,
            } satisfies Prisma.DiscussionMessageSelect,
          },
          cvssHistory: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              newVector: true,
              newScore: true,
              explanationCiphertext: true,
              createdAt: true,
            } satisfies Prisma.CvssAssessmentHistorySelect,
          },
          remediations: {
            orderBy: { attemptNo: 'desc' },
            select: {
              id: true,
              attemptNo: true,
              status: true,
              evidenceType: true,
              commitSha: true,
              targetBranch: true,
              deploymentEnv: true,
              deployedVersion: true,
              deployedAt: true,
              createdAt: true,
            } satisfies Prisma.RemediationRecordSelect,
          },
        } satisfies Prisma.ReportSelect,
      });
      if (!report) {
        throw new NotFoundException(`Guest report '${reportId}' not found.`);
      }
      return {
        ...report,
        riskRationaleCiphertext: null,
      };
    });
  }

  /**
   * Executes a guest mutation (POST_COMMENT, WITHDRAW_REPORT, VERIFIED_RESEARCHER, RETEST_FAILED)
   * authenticated by BOTH bearer token AND RFC 8785 JCS OpenPGP v6 detached signature (FR-1.6f),
   * with atomic `guest_mutation_nonces` idempotency and hash-chained audit logging.
   */
  async mutateGuestReport(
    reportId: string,
    guestToken: string | undefined,
    detachedSignature: string | undefined,
    dto: GuestMutateReportDto,
  ) {
    const ctx = await this.lookupGuestReportContext(reportId);
    this.assertValidGuestToken(guestToken, ctx.guest_token_hash);
    if (!ctx.guest_public_key) {
      throw new UnauthorizedException('Report has no registered guest public key.');
    }

    // 1. Validate action-specific encrypted payload before verifying signature
    if (dto.action === 'POST_COMMENT' || dto.action === 'VERIFIED_RESEARCHER' || dto.action === 'RETEST_FAILED') {
      if (!dto.encryptedBody?.trim()) {
        throw new BadRequestException(`Action ${dto.action} requires an OpenPGP v6 encryptedBody.`);
      }
      const env = parseOpenPgpV6EncryptedMessage(dto.encryptedBody);
      if (env.seipdv2BodySha256 !== dto.payloadSha256.toLowerCase()) {
        throw new BadRequestException('payloadSha256 does not match the OpenPGP v6 SEIPDv2 ciphertext body.');
      }
    }
    if ((dto.action === 'VERIFIED_RESEARCHER' || dto.action === 'RETEST_FAILED') && !dto.remediationRecordId) {
      throw new BadRequestException(`Action ${dto.action} requires remediationRecordId (FR-1.6f).`);
    }

    // 2. Verify RFC 8785 JCS detached OpenPGP v6 signature outside DB tx (pure CPU)
    const verified = await verifyGuestDetachedSignature({
      guestPublicKeyArmor: ctx.guest_public_key,
      detachedSignatureArmor: detachedSignature,
      payload: {
        reportId,
        stateVersion: dto.stateVersion,
        action: dto.action,
        remediationRecordId: dto.remediationRecordId ?? null,
        payloadSha256: dto.payloadSha256,
        nonce: dto.nonce,
        issuedAt: dto.issuedAt,
        expiresAt: dto.expiresAt,
      },
    });

    const normalizedNonce = dto.nonce.toLowerCase();

    // 3. Atomic tenant-scoped canonical lock order (organizations -> reports), nonce idempotency, mutation & audit
    this.requireAudit();
    const outcome = await this.runWithTenant(ctx.organization_id, async (tx): Promise<ResearcherResponseOutcome<Record<string, unknown>>> => {
      const locked = await this.acquireCanonicalReportLocks(tx, ctx.organization_id, reportId);
      // Re-check the bearer token against the LOCKED row, before the nonce replay check: a rotation that
      // committed while this request waited for the lock has revoked the token checked earlier (audit 107 F1).
      this.assertValidGuestToken(guestToken, locked.guestTokenHash);

      const existingNonce = await tx.guestMutationNonce.findUnique({
        where: { reportId_nonce: { reportId, nonce: normalizedNonce } },
      });
      if (existingNonce) {
        const notExpired = !existingNonce.expiresAt || existingNonce.expiresAt > new Date();
        if (
          notExpired &&
          existingNonce.actionType === dto.action &&
          existingNonce.requestDigestSha256 === verified.requestSha256 &&
          existingNonce.responseBodyJson
        ) {
          return { paused: false, value: JSON.parse(existingNonce.responseBodyJson) as Record<string, unknown> };
        }
        throw new ConflictException('GUEST_NONCE_REPLAY_MISMATCH: Nonce has already been consumed.');
      }

      const report = await tx.report.findFirst({
        where: { id: reportId, organizationId: ctx.organization_id, guestActorId: ctx.guest_actor_id },
      });
      if (!report) throw new NotFoundException(`Guest report '${reportId}' not found.`);
      if (report.stateVersion !== dto.stateVersion) {
        throw new ConflictException(`Stale stateVersion: expected ${report.stateVersion}, got ${dto.stateVersion}.`);
      }

      // SRS Section 2.6 Priority-0 allowlist: clarification replies, withdrawals and retest attestations.
      if (dto.action !== 'POST_COMMENT' || report.state === ReportState.NEED_MORE_INFO) {
        await markQuotaPriority0(tx);
      }

      // FR-8.4: a quota rejection while the report waits on the researcher pauses its deadline instead.
      return runResearcherResponseOrPause(tx, { organizationId: ctx.organization_id, reportId, reportState: report.state }, async () => {
      let responsePayload: Record<string, unknown>;
      let auditAction: string;
      let fromState: string | null = report.state;
      let toState: string | null = report.state;

      if (dto.action === 'POST_COMMENT') {
        const msg = await tx.discussionMessage.create({
          data: {
            reportId,
            lane: 'RESEARCHER_ORG',
            senderActorType: ActorType.GUEST,
            encryptedBody: dto.encryptedBody!,
            bodySha256: dto.payloadSha256.toLowerCase(),
          },
          select: { id: true, lane: true, senderActorType: true, createdAt: true } satisfies Prisma.DiscussionMessageSelect,
        });
        auditAction = 'GUEST_COMMENT_POSTED';
        responsePayload = { success: true, action: dto.action, message: msg, stateVersion: report.stateVersion };
      } else if (dto.action === 'WITHDRAW_REPORT') {
        validateReportTransition({
          reportId,
          fromState: report.state,
          toState: ReportState.WITHDRAWN,
          actorUserId: ctx.guest_actor_id,
          reportHunterId: ctx.guest_actor_id,
        });
        const updated = await tx.report.updateMany({
          where: { id: reportId, organizationId: ctx.organization_id, stateVersion: dto.stateVersion },
          data: { state: ReportState.WITHDRAWN, stateVersion: { increment: 1 } },
        });
        if (updated.count !== 1) throw new ConflictException('Concurrent state update detected.');
        auditAction = 'REPORT_WITHDRAWN';
        toState = ReportState.WITHDRAWN;
        responsePayload = { success: true, action: dto.action, state: ReportState.WITHDRAWN, stateVersion: dto.stateVersion + 1 };
      } else {
        // VERIFIED_RESEARCHER or RETEST_FAILED bound to active remediation_record_id
        // FR-1.6f.2: must be the report's ACTIVE remediation record (current attempt), not any earlier attempt.
        const activeRem = await tx.remediationRecord.findFirst({
          where: { id: dto.remediationRecordId!, reportId },
        });
        if (!activeRem) {
          throw new BadRequestException(`Remediation record '${dto.remediationRecordId}' not found on report '${reportId}'.`);
        }
        if (activeRem.attemptNo !== report.remediationAttemptNo) {
          throw new ConflictException(
            `Remediation record '${dto.remediationRecordId}' is attempt ${activeRem.attemptNo}; the active attempt is ${report.remediationAttemptNo}.`,
          );
        }
        const targetState =
          dto.action === 'VERIFIED_RESEARCHER' ? ReportState.VERIFIED_RESEARCHER : ReportState.ACCEPTED;
        validateReportTransition({
          reportId,
          fromState: report.state,
          toState: targetState,
          actorUserId: ctx.guest_actor_id,
          reportHunterId: ctx.guest_actor_id,
          verificationNotesCiphertext: dto.encryptedBody,
        });

        const evidence = await tx.retestEvidence.create({
          data: {
            reportId,
            remediationRecordId: activeRem.id,
            attemptNo: activeRem.attemptNo,
            verifierActorType: ActorType.GUEST,
            verifierGuestActorId: ctx.guest_actor_id,
            fixConfirmed: dto.action === 'VERIFIED_RESEARCHER',
            verificationNotesCiphertext: dto.encryptedBody!,
          },
          select: { id: true, attemptNo: true, fixConfirmed: true, retestDate: true } satisfies Prisma.RetestEvidenceSelect,
        });

        const updated = await tx.report.updateMany({
          where: { id: reportId, organizationId: ctx.organization_id, stateVersion: dto.stateVersion },
          data: { state: targetState, stateVersion: { increment: 1 } },
        });
        if (updated.count !== 1) throw new ConflictException('Concurrent state update detected.');
        auditAction = dto.action === 'VERIFIED_RESEARCHER' ? 'RETEST_VERIFIED_RESEARCHER' : 'RETEST_FAILED';
        toState = targetState;
        responsePayload = {
          success: true,
          action: dto.action,
          state: targetState,
          stateVersion: dto.stateVersion + 1,
          retestEvidence: evidence,
        };
      }

      {
        await this.requireAudit().appendEvent(
          {
            organizationId: ctx.organization_id,
            organizationSlug: ctx.organization_slug,
            reportId,
            actorType: ActorType.GUEST,
            actorGuestActorId: ctx.guest_actor_id,
            action: auditAction,
            targetEntityType: 'REPORT',
            targetEntityId: reportId,
            fromState,
            toState,
            remediationRecordId: dto.remediationRecordId ?? null,
            evidencePayloadSha256: dto.payloadSha256.toLowerCase(),
          },
          tx,
        );
      }

      await tx.guestMutationNonce.create({
        data: {
          reportId,
          nonce: normalizedNonce,
          actionType: dto.action,
          requestDigestSha256: verified.requestSha256,
          responseBodyJson: JSON.stringify(responsePayload),
          expiresAt: verified.expiresAtDate,
        },
      });

      return responsePayload;
      });
    });
    if (outcome.paused) throw new CapacityDeadlinePausedException(outcome.code);
    return outcome.value;
  }

  /**
   * Signature-only guest bearer token rotation (FR-1.6e): requires NO bearer token so a dropped
   * rotation response never locks out the guest. Caches ONLY encrypted credentials (never plaintext token).
   */
  async rotateGuestToken(
    reportId: string,
    detachedSignature: string | undefined,
    dto: GuestRotateTokenDto,
  ) {
    const ctx = await this.lookupGuestReportContext(reportId);
    if (!ctx.guest_public_key) {
      throw new UnauthorizedException('Report has no registered guest public key.');
    }

    const verified = await verifyGuestDetachedSignature({
      guestPublicKeyArmor: ctx.guest_public_key,
      detachedSignatureArmor: detachedSignature,
      payload: {
        reportId,
        stateVersion: dto.stateVersion,
        action: 'ROTATE_GUEST_TOKEN',
        remediationRecordId: null,
        payloadSha256: dto.payloadSha256,
        nonce: dto.nonce,
        issuedAt: dto.issuedAt,
        expiresAt: dto.expiresAt,
      },
    });

    const normalizedNonce = dto.nonce.toLowerCase();

    // Generate & encrypt new guest credentials outside DB tx (zero plaintext token persisted)
    const newAccessToken = randomBytes(32).toString('hex');
    const newTokenHash = createHash('sha256').update(newAccessToken).digest('hex');
    const encryptedGuestCredentialsArmored = await encryptGuestCredentialsToPublicKey(ctx.guest_public_key, {
      report_id: reportId,
      guest_actor_id: ctx.guest_actor_id,
      access_token: newAccessToken,
    });

    this.requireAudit();
    return this.runWithTenant(ctx.organization_id, async (tx) => {
      await this.acquireCanonicalReportLocks(tx, ctx.organization_id, reportId);
      await markQuotaPriority0(tx); // FR-1.6e rotation is on the Priority-0 allowlist

      const existingNonce = await tx.guestMutationNonce.findUnique({
        where: { reportId_nonce: { reportId, nonce: normalizedNonce } },
      });
      if (existingNonce) {
        const notExpired = !existingNonce.expiresAt || existingNonce.expiresAt > new Date();
        if (
          notExpired &&
          existingNonce.actionType === 'ROTATE_GUEST_TOKEN' &&
          existingNonce.requestDigestSha256 === verified.requestSha256 &&
          existingNonce.responseBodyJson
        ) {
          return JSON.parse(existingNonce.responseBodyJson);
        }
        throw new ConflictException('GUEST_NONCE_REPLAY_MISMATCH: Rotation nonce has already been consumed.');
      }

      const report = await tx.report.findFirst({
        where: { id: reportId, organizationId: ctx.organization_id, guestActorId: ctx.guest_actor_id },
        select: { id: true, stateVersion: true } satisfies Prisma.ReportSelect,
      });
      if (!report) throw new NotFoundException(`Guest report '${reportId}' not found.`);
      if (report.stateVersion !== dto.stateVersion) {
        throw new ConflictException(`Stale stateVersion: expected ${report.stateVersion}, got ${dto.stateVersion}.`);
      }

      const updated = await tx.report.updateMany({
        where: {
          id: reportId,
          organizationId: ctx.organization_id,
          guestActorId: ctx.guest_actor_id,
          stateVersion: dto.stateVersion,
        },
        data: { guestTokenHash: newTokenHash, stateVersion: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw new ConflictException('Concurrent state update detected during guest token rotation.');
      }

      const responsePayload = {
        success: true,
        reportId,
        guestActorId: ctx.guest_actor_id,
        stateVersion: dto.stateVersion + 1,
        encryptedGuestCredentialsArmored,
      };

      {
        await this.requireAudit().appendEvent(
          {
            organizationId: ctx.organization_id,
            organizationSlug: ctx.organization_slug,
            reportId,
            actorType: ActorType.GUEST,
            actorGuestActorId: ctx.guest_actor_id,
            action: 'GUEST_TOKEN_ROTATED',
            targetEntityType: 'REPORT',
            targetEntityId: reportId,
            evidencePayloadSha256: verified.detachedSigSha256,
          },
          tx,
        );
      }

      await tx.guestMutationNonce.create({
        data: {
          reportId,
          nonce: normalizedNonce,
          actionType: 'ROTATE_GUEST_TOKEN',
          requestDigestSha256: verified.requestSha256,
          responseBodyJson: JSON.stringify(responsePayload),
          expiresAt: verified.expiresAtDate,
        },
      });

      return responsePayload;
    });
  }
}
