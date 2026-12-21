import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import {
  ActorType,
  NotificationStatus,
  MembershipRole,
  ReportState,
} from '@prisma/client';
import * as nodemailer from 'nodemailer';
import { PrismaService } from '../database/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { MarkDuplicateReportDto } from './dto/sla-and-notifications.dto.js';

const TERMINAL_REPORT_STATES: ReadonlySet<ReportState> = new Set<ReportState>([
  ReportState.VERIFIED_RESEARCHER,
  ReportState.VERIFIED_INTERNAL,
  ReportState.CLOSED_UNVERIFIED_TIMEOUT,
  ReportState.CLOSED_INCOMPLETE,
  ReportState.RISK_ACCEPTED,
  ReportState.REJECTED_INVALID,
  ReportState.REJECTED_SPAM,
  ReportState.DUPLICATE,
  ReportState.WITHDRAWN,
]);

const DEFENDER_ROLES: ReadonlySet<MembershipRole> = new Set<MembershipRole>([
  MembershipRole.ORG_OWNER,
  MembershipRole.ORG_ADMIN,
  MembershipRole.ORG_DEFENDER,
]);

const ADMIN_ROLES: ReadonlySet<MembershipRole> = new Set<MembershipRole>([
  MembershipRole.ORG_OWNER,
  MembershipRole.ORG_ADMIN,
]);

/** Max outbox rows per dispatch batch. */
const MAX_OUTBOX_BATCH_SIZE = 20;
/** Lease duration in milliseconds (10 minutes). */
const OUTBOX_LEASE_MS = 10 * 60 * 1000;
/** Stop starting new sends once within 60 seconds of lease expiry so Phase 2 + Phase 3 cannot outlive the lease. */
const BATCH_LEASE_SAFETY_MARGIN_MS = 60 * 1000;
/** Hard wall-clock deadline per email (caps slow/trickling SMTP servers regardless of socket inactivity timeouts). */
const PER_EMAIL_HARD_DEADLINE_MS = 20_000;
const SMTP_DNS_TIMEOUT_MS = 5_000;
const SMTP_CONNECTION_TIMEOUT_MS = 10_000;
const SMTP_GREETING_TIMEOUT_MS = 10_000;
const SMTP_SOCKET_TIMEOUT_MS = 15_000;

@Injectable()
export class SlaAndNotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private resolveAppBaseUrl(): string {
    const raw = process.env.APP_URL?.trim();
    if (raw) {
      let parsed: URL;
      try {
        parsed = new URL(raw);
      } catch {
        throw new InternalServerErrorException('APP_URL must be a valid absolute URL.');
      }
      const isProd = process.env.NODE_ENV === 'production';
      const validProtocol = isProd
        ? parsed.protocol === 'https:'
        : parsed.protocol === 'https:' || parsed.protocol === 'http:';
      if (!validProtocol || parsed.username || parsed.password || parsed.search || parsed.hash) {
        throw new InternalServerErrorException(
          isProd
            ? 'APP_URL must be an https:// origin without credentials, query, or fragment in production.'
            : 'APP_URL must be an http(s):// origin without credentials, query, or fragment.',
        );
      }
      return parsed.origin;
    }
    if (process.env.NODE_ENV === 'test') {
      return 'http://localhost:3000';
    }
    throw new InternalServerErrorException(
      'APP_URL must be configured to build notification portal links (FR-5.3).',
    );
  }

  private async sendWithHardDeadline(
    transporter: nodemailer.Transporter,
    mailOptions: nodemailer.SendMailOptions,
    timeoutMs: number,
  ): Promise<void> {
    const abortController = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const optionsWithSignal = {
        ...mailOptions,
        signal: abortController.signal,
      } as nodemailer.SendMailOptions;
      await Promise.race([
        transporter.sendMail(optionsWithSignal),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            abortController.abort();
            reject(new Error(`SMTP send exceeded hard wall-clock deadline (${timeoutMs}ms)`));
          }, timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * FR-5.3: Link a report as a DUPLICATE of another canonical report in the same organization.
   * Acquires canonical FOR UPDATE locks (organizations -> reports ordered by id) BEFORE reading
   * report state and enforces optimistic stateVersion CAS on the update to prevent races.
   * Appends a hash-chained audit event and enqueues a Class A NotificationOutbox row.
   */
  async markReportDuplicate(
    organizationId: string,
    reportId: string,
    actorUserId: string,
    actorRole: MembershipRole | undefined,
    dto: MarkDuplicateReportDto,
  ) {
    if (!actorRole || !DEFENDER_ROLES.has(actorRole)) {
      throw new ForbiddenException(
        'Only ORG_OWNER, ORG_ADMIN, or ORG_DEFENDER can mark a report as duplicate (FR-5.3).',
      );
    }
    if (reportId === dto.duplicateOfReportId) {
      throw new BadRequestException('A report cannot be marked as a duplicate of itself (FR-5.3).');
    }

    return this.prisma.withTenantContext(organizationId, async (tx) => {
      // Canonical lock order BEFORE reading mutable report state:
      // organizations -> reports (ordered by id) to prevent deadlocks and stale-state races (FR-1.6f / FR-7.1b).
      await tx.$executeRaw`SELECT 1 FROM bbt_core.organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
      const orderedIds = [reportId, dto.duplicateOfReportId].sort();
      for (const lockId of orderedIds) {
        await tx.$executeRaw`SELECT 1 FROM bbt_core.reports WHERE id = ${lockId}::uuid AND organization_id = ${organizationId}::uuid FOR UPDATE`;
      }

      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { slug: true },
      });
      if (!org) {
        throw new NotFoundException('Organization not found.');
      }

      const [report, canonical] = await Promise.all([
        tx.report.findFirst({
          where: { id: reportId, organizationId },
          select: {
            id: true,
            displayId: true,
            state: true,
            stateVersion: true,
            operationalLabel: true,
            hunter: { select: { email: true } },
          },
        }),
        tx.report.findFirst({
          where: { id: dto.duplicateOfReportId, organizationId },
          select: { id: true, displayId: true, state: true },
        }),
      ]);

      if (!report) {
        throw new NotFoundException('Target report not found in this organization.');
      }
      if (!canonical) {
        throw new NotFoundException('Canonical duplicate-of report not found in this organization.');
      }
      if (TERMINAL_REPORT_STATES.has(report.state)) {
        throw new ConflictException(`Cannot mark report in terminal state ${report.state} as DUPLICATE.`);
      }

      const nextStateVersion = report.stateVersion + 1;
      const updateResult = await tx.report.updateMany({
        where: {
          id: report.id,
          organizationId,
          stateVersion: report.stateVersion,
        },
        data: {
          state: ReportState.DUPLICATE,
          stateVersion: nextStateVersion,
          duplicateOfReportId: canonical.id,
          ...(dto.rejectionReasonCiphertext
            ? { rejectionReasonCiphertext: dto.rejectionReasonCiphertext }
            : {}),
        },
      });
      if (updateResult.count !== 1) {
        throw new ConflictException(
          'Report state changed concurrently while marking duplicate; please retry.',
        );
      }

      const updated = {
        id: report.id,
        displayId: report.displayId,
        state: ReportState.DUPLICATE,
        stateVersion: nextStateVersion,
        duplicateOfReportId: canonical.id,
      };

      const auditEvent = await this.auditService.appendEvent(
        {
          organizationId,
          organizationSlug: org.slug,
          reportId: report.id,
          actorType: ActorType.DEFENDER,
          actorUserId,
          action: 'REPORT_MARKED_DUPLICATE',
          targetEntityType: 'REPORT',
          targetEntityId: report.id,
          stateVersion: nextStateVersion,
          fromState: report.state,
          toState: ReportState.DUPLICATE,
        },
        tx,
      );

      // Class A metadata ONLY — zero Class B/C plaintext or ciphertext bytes (FR-5.3 / FR-5.4).
      // Never fabricate an email address for guest-submitted reports or fake a null checkpoint receipt.
      const recipientEmail = report.hunter?.email?.trim() || null;
      const realReceipt =
        auditEvent?.receipt ??
        (auditEvent?.event?.checkpointSignature
          ? {
              tenantSeqNo: String(auditEvent.event.tenantSeqNo),
              tenantRowHash: auditEvent.event.tenantRowHash,
              checkpointSignature: auditEvent.event.checkpointSignature,
            }
          : null);

      const outbox = recipientEmail
        ? await tx.notificationOutbox.create({
            data: {
              organizationId,
              reportId: report.id,
              eventType: 'REPORT_DUPLICATE',
              recipientEmail,
              payloadJson: JSON.stringify({
                eventType: 'REPORT_DUPLICATE',
                reportId: report.id,
                displayId: report.displayId,
                operationalLabel: report.operationalLabel ?? 'UNSPECIFIED_SECURITY_DEFECT',
                duplicateOfReportId: canonical.id,
                duplicateOfDisplayId: canonical.displayId,
                fromState: report.state,
                state: ReportState.DUPLICATE,
                stateVersion: nextStateVersion,
                portalUrl: `${this.resolveAppBaseUrl()}/auth/login?report=${encodeURIComponent(report.id)}`,
                ...(realReceipt ? { checkpointReceipt: realReceipt } : {}),
              }),
              status: NotificationStatus.PENDING,
            },
            select: { id: true, eventType: true, status: true },
          })
        : null;

      return {
        report: updated,
        notificationOutbox: outbox,
      };
    });
  }

  /**
   * FR-5.4: Dispatch PENDING Class A NotificationOutbox rows for the active organization.
   * Sends via SMTP when EMAIL_HOST is configured outside test mode; otherwise performs
   * safe dry-run delivery in tests and fails closed without burning retries when unconfigured.
   */
  async dispatchPendingOutbox(
    organizationId: string,
    actorRole: MembershipRole | undefined,
    limit = MAX_OUTBOX_BATCH_SIZE,
  ) {
    if (!actorRole || !ADMIN_ROLES.has(actorRole)) {
      throw new ForbiddenException('Only ORG_OWNER or ORG_ADMIN can dispatch notification outbox (FR-5.4).');
    }
    return this.deliverPendingOutbox(organizationId, limit);
  }

  /**
   * Delivers one tenant's PENDING outbox rows; used by admins and the hourly cron (FR-5.4).
   * - Phase 1 atomically claims and leases rows with an exact per-run `leaseExpiresAt` timestamp
   *   via `FOR UPDATE SKIP LOCKED` (no unleased fallback).
   * - Phase 2 performs SMTP network I/O outside any DB transaction with explicit Nodemailer
   *   timeouts (`dnsTimeout`, `connectionTimeout`, `greetingTimeout`, `socketTimeout`), a hard
   *   per-email wall-clock deadline (`PER_EMAIL_HARD_DEADLINE_MS`), and a hard batch cutoff
   *   60 seconds before `leaseExpiresAt` so a batch cannot outlive its lease even against a
   *   slow/trickling SMTP server.
   * - Phase 3 updates status and releases `claim_expires_at` strictly conditioned on
   *   `status = 'PENDING' AND claim_expires_at = leaseExpiresAt` (lease ownership check).
   */
  async deliverPendingOutbox(organizationId: string, limit = MAX_OUTBOX_BATCH_SIZE) {
    const boundedLimit = Math.min(Math.max(1, limit), MAX_OUTBOX_BATCH_SIZE);
    const smtpHost = process.env.EMAIL_HOST?.trim();
    const isTestEnv = process.env.NODE_ENV === 'test';
    const useLiveSmtp = Boolean(smtpHost) && !isTestEnv;
    const transporter = useLiveSmtp
      ? nodemailer.createTransport({
          host: smtpHost,
          port: Number(process.env.EMAIL_PORT || 587),
          secure: process.env.EMAIL_SECURE === 'true',
          dnsTimeout: SMTP_DNS_TIMEOUT_MS,
          connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
          greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
          socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
          auth:
            process.env.EMAIL_USER && process.env.EMAIL_PASS
              ? { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
              : undefined,
        })
      : null;

    // Exact millisecond-precision lease timestamp owned by this invocation (matches TIMESTAMPTZ(3)).
    const leaseExpiresAt = new Date(Date.now() + OUTBOX_LEASE_MS);
    const batchHardStopAtMs = leaseExpiresAt.getTime() - BATCH_LEASE_SAFETY_MARGIN_MS;

    // Phase 1: Short RLS transaction that atomically claims and leases PENDING rows.
    const pending = await this.prisma.withTenantContext(organizationId, async (tx) => {
      const claimedIds = await tx.$queryRaw<Array<{ id: string }>>`
        WITH claimed AS (
          SELECT id
          FROM bbt_core.notification_outbox
          WHERE organization_id = ${organizationId}::uuid
            AND status = 'PENDING'::bbt_core.notification_status
            AND (claim_expires_at IS NULL OR claim_expires_at < NOW())
          ORDER BY created_at ASC
          LIMIT ${boundedLimit}
          FOR UPDATE SKIP LOCKED
        )
        UPDATE bbt_core.notification_outbox o
        SET claim_expires_at = ${leaseExpiresAt}::timestamptz(3)
        FROM claimed
        WHERE o.id = claimed.id
        RETURNING o.id
      `;
      if (claimedIds.length === 0) return [];
      return tx.notificationOutbox.findMany({
        where: {
          organizationId,
          id: { in: claimedIds.map((r) => r.id) },
          status: NotificationStatus.PENDING,
        },
        orderBy: { createdAt: 'asc' },
      });
    });

    if (pending.length === 0) {
      return {
        processed: 0,
        sent: 0,
        failed: 0,
        deliveryMode: transporter ? 'smtp' : isTestEnv ? 'dry_run' : 'unconfigured',
      };
    }

    // Fail closed when SMTP is unconfigured outside tests: release owned lease & record lastError without burning retryCount.
    if (!transporter && !isTestEnv) {
      const unconfiguredError = 'SMTP delivery is not configured (EMAIL_HOST is unset).';
      await this.prisma.withTenantContext(organizationId, async (tx) => {
        for (const item of pending) {
          await tx.$executeRaw`
            UPDATE bbt_core.notification_outbox
            SET last_error = ${unconfiguredError},
                claim_expires_at = NULL
            WHERE id = ${item.id}::uuid
              AND organization_id = ${organizationId}::uuid
              AND status = 'PENDING'::bbt_core.notification_status
              AND claim_expires_at = ${leaseExpiresAt}::timestamptz(3)
          `;
        }
      });
      return {
        processed: pending.length,
        sent: 0,
        failed: pending.length,
        deliveryMode: 'unconfigured',
      };
    }

    // Phase 2: Perform SMTP delivery OUTSIDE any database transaction, respecting hard wall-clock deadlines.
    const outcomes: Array<{ id: string; status: 'sent' | 'failed' | 'deferred'; retryCount: number; error: string | null }> = [];
    for (const item of pending) {
      const remainingMs = batchHardStopAtMs - Date.now();
      if (remainingMs <= 0) {
        // Hard batch cutoff reached before lease expiry: release lease cleanly without burning retryCount.
        outcomes.push({ id: item.id, status: 'deferred', retryCount: item.retryCount, error: null });
        continue;
      }
      try {
        if (transporter) {
          const perEmailDeadline = Math.min(PER_EMAIL_HARD_DEADLINE_MS, remainingMs);
          await this.sendWithHardDeadline(
            transporter,
            {
              from: process.env.EMAIL_FROM || 'noreply@bugbountytracker.local',
              to: item.recipientEmail,
              subject: `[BugBountyTracker] ${item.eventType}`,
              text: item.payloadJson,
            },
            perEmailDeadline,
          );
        }
        outcomes.push({ id: item.id, status: 'sent', retryCount: item.retryCount, error: null });
      } catch (err) {
        const message = err instanceof Error ? err.message.slice(0, 500) : 'SMTP dispatch error';
        outcomes.push({ id: item.id, status: 'failed', retryCount: item.retryCount, error: message });
      }
    }

    // Phase 3: Short RLS write transaction conditioned on status=PENDING AND owned leaseExpiresAt.
    let sent = 0;
    let failed = 0;
    await this.prisma.withTenantContext(organizationId, async (tx) => {
      for (const outcome of outcomes) {
        if (outcome.status === 'sent') {
          const affected = await tx.$executeRaw`
            UPDATE bbt_core.notification_outbox
            SET status = 'SENT'::bbt_core.notification_status,
                sent_at = NOW(),
                last_error = NULL,
                claim_expires_at = NULL
            WHERE id = ${outcome.id}::uuid
              AND organization_id = ${organizationId}::uuid
              AND status = 'PENDING'::bbt_core.notification_status
              AND claim_expires_at = ${leaseExpiresAt}::timestamptz(3)
          `;
          if (Number(affected) === 1) sent += 1;
        } else if (outcome.status === 'failed') {
          const nextRetry = outcome.retryCount + 1;
          const nextStatus = nextRetry >= 5 ? NotificationStatus.FAILED : NotificationStatus.PENDING;
          const affected = await tx.$executeRaw`
            UPDATE bbt_core.notification_outbox
            SET status = ${nextStatus}::bbt_core.notification_status,
                retry_count = ${nextRetry},
                last_error = ${outcome.error},
                claim_expires_at = NULL
            WHERE id = ${outcome.id}::uuid
              AND organization_id = ${organizationId}::uuid
              AND status = 'PENDING'::bbt_core.notification_status
              AND claim_expires_at = ${leaseExpiresAt}::timestamptz(3)
          `;
          if (Number(affected) === 1) failed += 1;
        } else {
          // Deferred before lease expiry: release our owned lease without incrementing retryCount.
          await tx.$executeRaw`
            UPDATE bbt_core.notification_outbox
            SET claim_expires_at = NULL
            WHERE id = ${outcome.id}::uuid
              AND organization_id = ${organizationId}::uuid
              AND status = 'PENDING'::bbt_core.notification_status
              AND claim_expires_at = ${leaseExpiresAt}::timestamptz(3)
          `;
        }
      }
    });

    return {
      processed: pending.length,
      sent,
      failed,
      deliveryMode: transporter ? 'smtp' : 'dry_run',
    };
  }
}
