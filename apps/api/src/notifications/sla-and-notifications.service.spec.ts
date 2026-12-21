import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { NotificationStatus, MembershipRole, ReportState } from '@prisma/client';
import { SlaAndNotificationsService } from './sla-and-notifications.service.js';

function createMocks() {
  const callOrder: string[] = [];
  const tx = {
    $queryRaw: vi.fn(async () => [] as Array<{ id: string }>),
    $executeRaw: vi.fn(async () => {
      callOrder.push('lock');
      return 1;
    }),
    organization: {
      findUnique: vi.fn(async () => {
        callOrder.push('org');
        return { slug: 'acme-sec' };
      }),
    },
    report: {
      findFirst: vi.fn<(...args: unknown[]) => Promise<unknown>>(async () => {
        callOrder.push('read');
        return null;
      }),
      findMany: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    notificationOutbox: {
      create: vi.fn().mockResolvedValue({ id: 'outbox-1', eventType: 'REPORT_DUPLICATE', status: NotificationStatus.PENDING }),
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };

  const prisma = {
    withTenantContext: vi.fn(async (_orgId: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };

  const auditService = {
    appendEvent: vi.fn().mockResolvedValue({
      id: 'audit-1',
      receipt: {
        tenantSeqNo: '7',
        tenantRowHash: 'abc123',
        checkpointSignature: 'sig-ed25519',
      },
    }),
  };

  const service = new SlaAndNotificationsService(prisma as any, auditService as any);
  return { service, tx, prisma, auditService, callOrder };
}

describe('SlaAndNotificationsService (FR-5.3, FR-5.4, FR-7.5)', () => {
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

    it('acquires FOR UPDATE locks BEFORE reading report state, guards stateVersion CAS, and includes fromState + real receipt + authenticated portalUrl', async () => {
      const { service, tx, auditService, callOrder } = createMocks();
      tx.report.findFirst
        .mockImplementationOnce(async () => {
          callOrder.push('read-target');
          return {
            id: 'rep-1',
            displayId: 'BBT-1',
            state: ReportState.TRIAGING,
            stateVersion: 2,
            operationalLabel: 'SQL_INJECTION',
            hunter: { email: 'hunter@research.test' },
          };
        })
        .mockImplementationOnce(async () => {
          callOrder.push('read-canonical');
          return { id: 'rep-2', displayId: 'BBT-2', state: ReportState.ACCEPTED };
        });

      const res = await service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
        duplicateOfReportId: 'rep-2',
      });

      // Lock order: 3 FOR UPDATE calls (org + 2 reports) strictly BEFORE any report read
      expect(callOrder.slice(0, 3)).toEqual(['lock', 'lock', 'lock']);
      expect(callOrder.indexOf('read-target')).toBeGreaterThan(2);

      // Optimistic stateVersion CAS guard
      expect(tx.report.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'rep-1', organizationId: 'org-1', stateVersion: 2 },
          data: expect.objectContaining({
            state: ReportState.DUPLICATE,
            stateVersion: 3,
            duplicateOfReportId: 'rep-2',
          }),
        }),
      );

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

      const outboxCall = tx.notificationOutbox.create.mock.calls[0][0];
      const payload = JSON.parse(outboxCall.data.payloadJson);
      expect(payload.fromState).toBe(ReportState.TRIAGING);
      expect(payload.state).toBe(ReportState.DUPLICATE);
      expect(payload.checkpointReceipt).toEqual({
        tenantSeqNo: '7',
        tenantRowHash: 'abc123',
        checkpointSignature: 'sig-ed25519',
      });
      expect(payload.portalUrl).toBe('http://localhost:3000/auth/login?report=rep-1');
    });

    it('fails closed outside test mode when APP_URL is unset', async () => {
      const { service, tx } = createMocks();
      const prevNodeEnv = process.env.NODE_ENV;
      const prevAppUrl = process.env.APP_URL;
      process.env.NODE_ENV = 'production';
      delete process.env.APP_URL;
      try {
        tx.report.findFirst
          .mockResolvedValueOnce({
            id: 'rep-1',
            displayId: 'BBT-1',
            state: ReportState.TRIAGING,
            stateVersion: 2,
            hunter: { email: 'hunter@research.test' },
          })
          .mockResolvedValueOnce({ id: 'rep-2', displayId: 'BBT-2', state: ReportState.ACCEPTED });

        await expect(
          service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
            duplicateOfReportId: 'rep-2',
          }),
        ).rejects.toBeInstanceOf(InternalServerErrorException);
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevAppUrl !== undefined) process.env.APP_URL = prevAppUrl;
      }
    });

    it('throws ConflictException when stateVersion CAS update affects 0 rows', async () => {
      const { service, tx } = createMocks();
      tx.report.findFirst
        .mockResolvedValueOnce({ id: 'rep-1', displayId: 'BBT-1', state: ReportState.TRIAGING, stateVersion: 2, hunter: null })
        .mockResolvedValueOnce({ id: 'rep-2', displayId: 'BBT-2', state: ReportState.ACCEPTED });
      tx.report.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
          duplicateOfReportId: 'rep-2',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('dispatchPendingOutbox (FR-5.4 & Audit #132 F8 lease)', () => {
    it('claims rows atomically via $queryRaw lease CTE and releases owned lease on SENT', async () => {
      const { service, tx } = createMocks();
      tx.$queryRaw.mockResolvedValueOnce([{ id: 'out-1' }]);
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
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
      expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
      const updateSql = ((tx.$executeRaw.mock.calls[0] as unknown[])[0] as string[]).join(' ');
      expect(updateSql).toContain('claim_expires_at =');
    });

    it('Audit #135 N12: does not count row as SENT when Phase 3 ownership guard returns 0 affected rows', async () => {
      const { service, tx } = createMocks();
      tx.$queryRaw.mockResolvedValueOnce([{ id: 'out-stolen' }]);
      tx.notificationOutbox.findMany.mockResolvedValueOnce([
        {
          id: 'out-stolen',
          organizationId: 'org-1',
          eventType: 'REPORT_DUPLICATE',
          recipientEmail: 'sec@acme.test',
          payloadJson: '{"eventType":"REPORT_DUPLICATE"}',
          status: NotificationStatus.PENDING,
          retryCount: 0,
        },
      ]);
      // Simulate lease taken over mid-flight by another dispatcher: ownership-guarded UPDATE matches 0 rows.
      tx.$executeRaw.mockResolvedValueOnce(0);

      const res = await service.dispatchPendingOutbox('org-1', MembershipRole.ORG_OWNER, 10);

      expect(res).toEqual({
        processed: 1,
        sent: 0,
        failed: 0,
        deliveryMode: 'dry_run',
      });
      const updateSql = ((tx.$executeRaw.mock.calls[0] as unknown[])[0] as string[]).join(' ');
      expect(updateSql).toContain('claim_expires_at =');
    });

    it('skips dispatch when $queryRaw returns 0 unclaimed rows (active lease held by another worker)', async () => {
      const { service, tx } = createMocks();
      tx.$queryRaw.mockResolvedValueOnce([]);

      const res = await service.dispatchPendingOutbox('org-1', MembershipRole.ORG_OWNER, 10);

      expect(res).toEqual({
        processed: 0,
        sent: 0,
        failed: 0,
        deliveryMode: 'dry_run',
      });
      expect(tx.notificationOutbox.findMany).not.toHaveBeenCalled();
      expect(tx.$executeRaw).not.toHaveBeenCalled();
    });

    it('fails closed outside test mode when EMAIL_HOST is unset without incrementing retryCount and releases lease', async () => {
      const { service, tx } = createMocks();
      const prevNodeEnv = process.env.NODE_ENV;
      const prevHost = process.env.EMAIL_HOST;
      process.env.NODE_ENV = 'production';
      delete process.env.EMAIL_HOST;
      try {
        tx.$queryRaw.mockResolvedValueOnce([{ id: 'out-prod-1' }]);
        tx.notificationOutbox.findMany.mockResolvedValueOnce([
          {
            id: 'out-prod-1',
            organizationId: 'org-1',
            eventType: 'REPORT_DUPLICATE',
            recipientEmail: 'hunter@research.test',
            payloadJson: '{"eventType":"REPORT_DUPLICATE"}',
            status: NotificationStatus.PENDING,
            retryCount: 0,
          },
        ]);

        const res = await service.deliverPendingOutbox('org-1', 10);

        expect(res).toEqual({
          processed: 1,
          sent: 0,
          failed: 1,
          deliveryMode: 'unconfigured',
        });
        expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevHost !== undefined) process.env.EMAIL_HOST = prevHost;
      }
    });
  });
});
