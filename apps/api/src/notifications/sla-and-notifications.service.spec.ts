import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { NotificationStatus, MembershipRole, ReportState } from '@prisma/client';
import { SlaAndNotificationsService } from './sla-and-notifications.service.js';

function createMocks() {
  const tx = {
    organization: {
      findUnique: vi.fn().mockResolvedValue({ slug: 'acme-sec' }),
    },
    report: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    notificationOutbox: {
      create: vi.fn().mockResolvedValue({ id: 'outbox-1', eventType: 'REPORT_DUPLICATE', status: NotificationStatus.PENDING }),
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn(),
    },
  };

  const prisma = {
    withTenantContext: vi.fn(async (_orgId: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };

  const auditService = {
    appendEvent: vi.fn().mockResolvedValue({ id: 'audit-1' }),
  };

  const service = new SlaAndNotificationsService(prisma as any, auditService as any);
  return { service, tx, prisma, auditService };
}

describe('SlaAndNotificationsService (FR-5.3, FR-5.4, FR-5.5, FR-7.5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('markReportDuplicate (FR-5.3)', () => {
    it('rejects ORG_READONLY role', async () => {
      const { service } = createMocks();
      await expect(
        service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_READONLY, {
          duplicateOfReportId: 'rep-2',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('rejects self-duplicate linking', async () => {
      const { service } = createMocks();
      await expect(
        service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
          duplicateOfReportId: 'rep-1',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects cross-tenant canonical report (not found inside org context)', async () => {
      const { service, tx } = createMocks();
      tx.report.findFirst
        .mockResolvedValueOnce({ id: 'rep-1', displayId: 'BBT-1', state: ReportState.TRIAGING, stateVersion: 2, hunter: null })
        .mockResolvedValueOnce(null);

      await expect(
        service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
          duplicateOfReportId: 'rep-other-org',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejects terminal target reports', async () => {
      const { service, tx } = createMocks();
      tx.report.findFirst
        .mockResolvedValueOnce({ id: 'rep-1', displayId: 'BBT-1', state: ReportState.WITHDRAWN, stateVersion: 3, hunter: null })
        .mockResolvedValueOnce({ id: 'rep-2', displayId: 'BBT-2', state: ReportState.ACCEPTED });

      await expect(
        service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
          duplicateOfReportId: 'rep-2',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('transitions to DUPLICATE, appends audit event, and enqueues Class A NotificationOutbox row', async () => {
      const { service, tx, auditService } = createMocks();
      tx.report.findFirst
        .mockResolvedValueOnce({
          id: 'rep-1',
          displayId: 'BBT-1',
          state: ReportState.TRIAGING,
          stateVersion: 2,
          hunter: { email: 'hunter@research.test' },
        })
        .mockResolvedValueOnce({ id: 'rep-2', displayId: 'BBT-2', state: ReportState.ACCEPTED });
      tx.report.update.mockResolvedValue({
        id: 'rep-1',
        displayId: 'BBT-1',
        state: ReportState.DUPLICATE,
        stateVersion: 3,
        duplicateOfReportId: 'rep-2',
      });

      const res = await service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
        duplicateOfReportId: 'rep-2',
      });

      expect(res.report.state).toBe(ReportState.DUPLICATE);
      expect(res.report.duplicateOfReportId).toBe('rep-2');
      expect(auditService.appendEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'REPORT_MARKED_DUPLICATE',
          fromState: ReportState.TRIAGING,
          toState: ReportState.DUPLICATE,
          stateVersion: 3,
        }),
        tx,
      );
      expect(tx.notificationOutbox.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            eventType: 'REPORT_DUPLICATE',
            recipientEmail: 'hunter@research.test',
            status: NotificationStatus.PENDING,
          }),
        }),
      );
    });
  });

  describe('toggleCapacityPause (FR-5.5)', () => {
    it('pauses and shifts non-null SLA/timeout deadlines forward on resume', async () => {
      const { service, tx, auditService } = createMocks();
      const pausedAt = new Date('2026-12-20T10:00:00.000Z');
      const resumedAt = new Date('2026-12-20T12:00:00.000Z'); // +2 hours (7,200,000 ms)
      const originalDue = new Date('2026-12-22T10:00:00.000Z');

      tx.report.findFirst.mockResolvedValueOnce({
        id: 'rep-1',
        state: ReportState.ACCEPTED,
        stateVersion: 4,
        capacityDeadlinePaused: true,
        capacityPausedAt: pausedAt,
        slaTriageDue: null,
        slaRemediationDue: originalDue,
        infoTimeoutDue: null,
        retestTimeoutDue: null,
      });
      tx.report.update.mockImplementation(async ({ data }) => ({ id: 'rep-1', ...data }));

      const res = await service.toggleCapacityPause(
        'org-1',
        'rep-1',
        'user-1',
        MembershipRole.ORG_OWNER,
        false,
        resumedAt,
      );

      expect(res.shiftedMs).toBe(7_200_000);
      expect(res.capacityDeadlinePaused).toBe(false);
      expect(res.slaRemediationDue?.toISOString()).toBe('2026-12-22T12:00:00.000Z');
      expect(auditService.appendEvent).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'SLA_CAPACITY_RESUMED' }),
        tx,
      );
    });
  });

  describe('runSlaTimeoutSweeps (FR-7.5)', () => {
    it('closes expired NEED_MORE_INFO and RETEST_PENDING reports and enqueues outbox events', async () => {
      const { service, tx, auditService } = createMocks();
      const now = new Date('2026-12-20T15:00:00.000Z');
      tx.report.findMany
        .mockResolvedValueOnce([
          { id: 'rep-info', displayId: 'BBT-10', state: ReportState.NEED_MORE_INFO, stateVersion: 2, hunter: null },
        ])
        .mockResolvedValueOnce([
          { id: 'rep-retest', displayId: 'BBT-11', state: ReportState.RETEST_PENDING, stateVersion: 5, hunter: null },
        ]);

      const res = await service.runSlaTimeoutSweeps('org-1', 'admin-1', MembershipRole.ORG_ADMIN, now);

      expect(res.closedIncompleteIds).toEqual(['rep-info']);
      expect(res.closedUnverifiedTimeoutIds).toEqual(['rep-retest']);
      expect(tx.report.update).toHaveBeenCalledTimes(2);
      expect(auditService.appendEvent).toHaveBeenCalledTimes(2);
      expect(tx.notificationOutbox.create).toHaveBeenCalledTimes(2);
    });
  });

  describe('dispatchPendingOutbox (FR-5.4)', () => {
    it('dispatches pending rows in dry-run mode during tests and marks them SENT', async () => {
      const { service, tx } = createMocks();
      tx.notificationOutbox.findMany.mockResolvedValueOnce([
        {
          id: 'out-1',
          organizationId: 'org-1',
          eventType: 'REPORT_DUPLICATE',
          recipientEmail: 'sec@acme.test',
          payloadJson: '{"eventType":"REPORT_DUPLICATE"}',
          status: NotificationStatus.PENDING,
          retryCount: 0,
        },
      ]);

      const res = await service.dispatchPendingOutbox('org-1', MembershipRole.ORG_OWNER, 10);

      expect(res).toEqual({
        processed: 1,
        sent: 1,
        failed: 0,
        deliveryMode: 'dry_run',
      });
      expect(tx.notificationOutbox.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'out-1' },
          data: expect.objectContaining({ status: NotificationStatus.SENT }),
        }),
      );
    });
  });
});
