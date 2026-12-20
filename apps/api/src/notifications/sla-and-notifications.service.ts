import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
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

@Injectable()
export class SlaAndNotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * FR-5.3: Link a report as a DUPLICATE of another canonical report in the same organization.
   * Blocks self-duplicates, cross-tenant targets, terminal reports, and read-only roles.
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
      const updated = await tx.report.update({
        where: { id: report.id },
        data: {
          state: ReportState.DUPLICATE,
          stateVersion: nextStateVersion,
          duplicateOfReportId: canonical.id,
          ...(dto.rejectionReasonCiphertext
            ? { rejectionReasonCiphertext: dto.rejectionReasonCiphertext }
            : {}),
        },
        select: {
          id: true,
          displayId: true,
          state: true,
          stateVersion: true,
          duplicateOfReportId: true,
        },
      });

      await this.auditService.appendEvent(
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

      // Class A metadata ONLY — zero Class B/C plaintext or ciphertext bytes (FR-5.4).
      const recipientEmail = report.hunter?.email ?? `security@${org.slug}.local`;
      const outbox = await tx.notificationOutbox.create({
        data: {
          organizationId,
          reportId: report.id,
          eventType: 'REPORT_DUPLICATE',
          recipientEmail,
          payloadJson: JSON.stringify({
            eventType: 'REPORT_DUPLICATE',
            reportId: report.id,
            displayId: report.displayId,
            duplicateOfReportId: canonical.id,
            duplicateOfDisplayId: canonical.displayId,
            state: ReportState.DUPLICATE,
            stateVersion: nextStateVersion,
          }),
          status: NotificationStatus.PENDING,
        },
        select: { id: true, eventType: true, status: true },
      });

      return {
        report: updated,
        notificationOutbox: outbox,
      };
    });
  }

  /**
   * FR-5.5: Pause or resume SLA & timeout deadlines during organizational capacity freeze.
   * On resume, shifts every non-null future/active deadline forward by the elapsed paused duration.
   */
  async toggleCapacityPause(
    organizationId: string,
    reportId: string,
    actorUserId: string,
    actorRole: MembershipRole | undefined,
    paused: boolean,
    now: Date = new Date(),
  ) {
    if (!actorRole || !ADMIN_ROLES.has(actorRole)) {
      throw new ForbiddenException('Only ORG_OWNER or ORG_ADMIN can toggle SLA capacity pause (FR-5.5).');
    }

    return this.prisma.withTenantContext(organizationId, async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { slug: true },
      });
      if (!org) {
        throw new NotFoundException('Organization not found.');
      }

      const report = await tx.report.findFirst({
        where: { id: reportId, organizationId },
        select: {
          id: true,
          state: true,
          stateVersion: true,
          capacityDeadlinePaused: true,
          capacityPausedAt: true,
          slaTriageDue: true,
          slaRemediationDue: true,
          infoTimeoutDue: true,
          retestTimeoutDue: true,
        },
      });
      if (!report) {
        throw new NotFoundException('Report not found in this organization.');
      }
      if (TERMINAL_REPORT_STATES.has(report.state)) {
        throw new ConflictException(`Cannot change capacity pause on terminal report state ${report.state}.`);
      }

      if (paused && report.capacityDeadlinePaused) {
        return {
          id: report.id,
          capacityDeadlinePaused: true,
          capacityPausedAt: report.capacityPausedAt,
          slaTriageDue: report.slaTriageDue,
          slaRemediationDue: report.slaRemediationDue,
          infoTimeoutDue: report.infoTimeoutDue,
          retestTimeoutDue: report.retestTimeoutDue,
          shiftedMs: 0,
        };
      }
      if (!paused && !report.capacityDeadlinePaused) {
        return {
          id: report.id,
          capacityDeadlinePaused: false,
          capacityPausedAt: null,
          slaTriageDue: report.slaTriageDue,
          slaRemediationDue: report.slaRemediationDue,
          infoTimeoutDue: report.infoTimeoutDue,
          retestTimeoutDue: report.retestTimeoutDue,
          shiftedMs: 0,
        };
      }

      let shiftedMs = 0;
      const shiftDate = (d: Date | null): Date | null =>
        d ? new Date(d.getTime() + shiftedMs) : null;

      let updateData: {
        capacityDeadlinePaused: boolean;
        capacityPausedAt: Date | null;
        slaTriageDue?: Date | null;
        slaRemediationDue?: Date | null;
        infoTimeoutDue?: Date | null;
        retestTimeoutDue?: Date | null;
      };

      if (paused) {
        updateData = {
          capacityDeadlinePaused: true,
          capacityPausedAt: now,
        };
      } else {
        shiftedMs = report.capacityPausedAt
          ? Math.max(0, now.getTime() - report.capacityPausedAt.getTime())
          : 0;
        updateData = {
          capacityDeadlinePaused: false,
          capacityPausedAt: null,
          slaTriageDue: shiftDate(report.slaTriageDue),
          slaRemediationDue: shiftDate(report.slaRemediationDue),
          infoTimeoutDue: shiftDate(report.infoTimeoutDue),
          retestTimeoutDue: shiftDate(report.retestTimeoutDue),
        };
      }

      const updated = await tx.report.update({
        where: { id: report.id },
        data: updateData,
        select: {
          id: true,
          capacityDeadlinePaused: true,
          capacityPausedAt: true,
          slaTriageDue: true,
          slaRemediationDue: true,
          infoTimeoutDue: true,
          retestTimeoutDue: true,
        },
      });

      await this.auditService.appendEvent(
        {
          organizationId,
          organizationSlug: org.slug,
          reportId: report.id,
          actorType: ActorType.DEFENDER,
          actorUserId,
          action: paused ? 'SLA_CAPACITY_PAUSED' : 'SLA_CAPACITY_RESUMED',
          targetEntityType: 'REPORT',
          targetEntityId: report.id,
          stateVersion: report.stateVersion,
          fromState: report.state,
          toState: report.state,
        },
        tx,
      );

      return {
        ...updated,
        shiftedMs,
      };
    });
  }

  /**
   * FR-7.5: Scheduled SLA & Timeout Sweep for the active organization.
   * - Sweeps NEED_MORE_INFO reports with infoTimeoutDue <= now (and not capacity-paused) -> CLOSED_INCOMPLETE.
   * - Sweeps RETEST_PENDING reports with retestTimeoutDue <= now (and not capacity-paused) -> CLOSED_UNVERIFIED_TIMEOUT.
   * Each transition appends a hash-chained TIMEOUT audit event and enqueues a Class A NotificationOutbox row.
   */
  async runSlaTimeoutSweeps(
    organizationId: string,
    actorUserId: string,
    actorRole: MembershipRole | undefined,
    now: Date = new Date(),
  ) {
    if (!actorRole || !ADMIN_ROLES.has(actorRole)) {
      throw new ForbiddenException('Only ORG_OWNER or ORG_ADMIN can execute SLA timeout sweeps (FR-7.5).');
    }

    return this.prisma.withTenantContext(organizationId, async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { slug: true },
      });
      if (!org) {
        throw new NotFoundException('Organization not found.');
      }

      const [expiredInfoReports, expiredRetestReports] = await Promise.all([
        tx.report.findMany({
          where: {
            organizationId,
            state: ReportState.NEED_MORE_INFO,
            capacityDeadlinePaused: false,
            infoTimeoutDue: { lte: now },
          },
          select: {
            id: true,
            displayId: true,
            state: true,
            stateVersion: true,
            hunter: { select: { email: true } },
          },
          orderBy: { createdAt: 'asc' },
        }),
        tx.report.findMany({
          where: {
            organizationId,
            state: ReportState.RETEST_PENDING,
            capacityDeadlinePaused: false,
            retestTimeoutDue: { lte: now },
          },
          select: {
            id: true,
            displayId: true,
            state: true,
            stateVersion: true,
            hunter: { select: { email: true } },
          },
          orderBy: { createdAt: 'asc' },
        }),
      ]);

      const closedIncompleteIds: string[] = [];
      for (const report of expiredInfoReports) {
        const nextVersion = report.stateVersion + 1;
        await tx.report.update({
          where: { id: report.id },
          data: {
            state: ReportState.CLOSED_INCOMPLETE,
            stateVersion: nextVersion,
          },
        });
        await this.auditService.appendEvent(
          {
            organizationId,
            organizationSlug: org.slug,
            reportId: report.id,
            actorType: ActorType.TIMEOUT,
            actorUserId,
            action: 'REPORT_INFO_TIMEOUT_CLOSED',
            targetEntityType: 'REPORT',
            targetEntityId: report.id,
            stateVersion: nextVersion,
            fromState: ReportState.NEED_MORE_INFO,
            toState: ReportState.CLOSED_INCOMPLETE,
          },
          tx,
        );
        await tx.notificationOutbox.create({
          data: {
            organizationId,
            reportId: report.id,
            eventType: 'INFO_TIMEOUT_CLOSED',
            recipientEmail: report.hunter?.email ?? `security@${org.slug}.local`,
            payloadJson: JSON.stringify({
              eventType: 'INFO_TIMEOUT_CLOSED',
              reportId: report.id,
              displayId: report.displayId,
              fromState: ReportState.NEED_MORE_INFO,
              toState: ReportState.CLOSED_INCOMPLETE,
              stateVersion: nextVersion,
            }),
            status: NotificationStatus.PENDING,
          },
        });
        closedIncompleteIds.push(report.id);
      }

      const closedUnverifiedTimeoutIds: string[] = [];
      for (const report of expiredRetestReports) {
        const nextVersion = report.stateVersion + 1;
        await tx.report.update({
          where: { id: report.id },
          data: {
            state: ReportState.CLOSED_UNVERIFIED_TIMEOUT,
            stateVersion: nextVersion,
          },
        });
        await this.auditService.appendEvent(
          {
            organizationId,
            organizationSlug: org.slug,
            reportId: report.id,
            actorType: ActorType.TIMEOUT,
            actorUserId,
            action: 'REPORT_RETEST_TIMEOUT_CLOSED',
            targetEntityType: 'REPORT',
            targetEntityId: report.id,
            stateVersion: nextVersion,
            fromState: ReportState.RETEST_PENDING,
            toState: ReportState.CLOSED_UNVERIFIED_TIMEOUT,
          },
          tx,
        );
        await tx.notificationOutbox.create({
          data: {
            organizationId,
            reportId: report.id,
            eventType: 'RETEST_TIMEOUT_CLOSED',
            recipientEmail: report.hunter?.email ?? `security@${org.slug}.local`,
            payloadJson: JSON.stringify({
              eventType: 'RETEST_TIMEOUT_CLOSED',
              reportId: report.id,
              displayId: report.displayId,
              fromState: ReportState.RETEST_PENDING,
              toState: ReportState.CLOSED_UNVERIFIED_TIMEOUT,
              stateVersion: nextVersion,
            }),
            status: NotificationStatus.PENDING,
          },
        });
        closedUnverifiedTimeoutIds.push(report.id);
      }

      return {
        sweptAt: now.toISOString(),
        closedIncompleteCount: closedIncompleteIds.length,
        closedIncompleteIds,
        closedUnverifiedTimeoutCount: closedUnverifiedTimeoutIds.length,
        closedUnverifiedTimeoutIds,
      };
    });
  }

  /**
   * FR-5.4: Dispatch PENDING Class A NotificationOutbox rows for the active organization.
   * Sends via SMTP when EMAIL_HOST is configured outside test mode; otherwise performs
   * safe dry-run delivery so tests/CI never trigger unintended external SMTP side effects.
   */
  async dispatchPendingOutbox(
    organizationId: string,
    actorRole: MembershipRole | undefined,
    limit = 25,
  ) {
    if (!actorRole || !ADMIN_ROLES.has(actorRole)) {
      throw new ForbiddenException('Only ORG_OWNER or ORG_ADMIN can dispatch notification outbox (FR-5.4).');
    }

    const boundedLimit = Math.min(Math.max(1, limit), 100);
    const smtpHost = process.env.EMAIL_HOST?.trim();
    const useLiveSmtp = Boolean(smtpHost) && process.env.NODE_ENV !== 'test';
    const transporter = useLiveSmtp
      ? nodemailer.createTransport({
          host: smtpHost,
          port: Number(process.env.EMAIL_PORT || 587),
          secure: process.env.EMAIL_SECURE === 'true',
          auth:
            process.env.EMAIL_USER && process.env.EMAIL_PASS
              ? { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
              : undefined,
        })
      : null;

    return this.prisma.withTenantContext(organizationId, async (tx) => {
      const pending = await tx.notificationOutbox.findMany({
        where: {
          organizationId,
          status: NotificationStatus.PENDING,
        },
        orderBy: { createdAt: 'asc' },
        take: boundedLimit,
      });

      let sent = 0;
      let failed = 0;

      for (const item of pending) {
        try {
          if (transporter) {
            await transporter.sendMail({
              from: process.env.EMAIL_FROM || 'noreply@bugbountytracker.local',
              to: item.recipientEmail,
              subject: `[BugBountyTracker] ${item.eventType}`,
              text: item.payloadJson,
            });
          }
          await tx.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: NotificationStatus.SENT,
              sentAt: new Date(),
              lastError: null,
            },
          });
          sent += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message.slice(0, 500) : 'SMTP dispatch error';
          await tx.notificationOutbox.update({
            where: { id: item.id },
            data: {
              status: item.retryCount + 1 >= 5 ? NotificationStatus.FAILED : NotificationStatus.PENDING,
              retryCount: item.retryCount + 1,
              lastError: message,
            },
          });
          failed += 1;
        }
      }

      return {
        processed: pending.length,
        sent,
        failed,
        deliveryMode: transporter ? 'smtp' : 'dry_run',
      };
    });
  }
}
