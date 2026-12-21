import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { NotificationStatus, MembershipRole, ReportState } from '@prisma/client';
import * as nodemailer from 'nodemailer';
import { SlaAndNotificationsService } from './sla-and-notifications.service.js';

vi.mock('nodemailer', () => ({
  createTransport: vi.fn(),
}));

function extractWhereClause(callArgs: unknown[]): string {
  const fullSql = (callArgs[0] as string[]).join(' ');
  const parts = fullSql.split(/\bWHERE\b/i);
  return parts[1] ?? '';
}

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

  afterEach(() => {
    vi.useRealTimers();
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

      expect(callOrder.slice(0, 3)).toEqual(['lock', 'lock', 'lock']);
      expect(callOrder.indexOf('read-target')).toBeGreaterThan(2);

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

    it('Audit #137 N16/N14: rejects unset, non-https, credentialed, query, and fragment APP_URLs in production, and accepts clean https origin', async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevAppUrl = process.env.APP_URL;
      process.env.NODE_ENV = 'production';
      try {
        const invalidUrls: Array<string | undefined> = [
          undefined,
          'not-a-url',
          'http://app.example.com',
          'https://user:pass@app.example.com',
          'https://app.example.com?x=1',
          'https://app.example.com#frag',
        ];
        for (const candidate of invalidUrls) {
          const { service, tx } = createMocks();
          if (candidate === undefined) {
            delete process.env.APP_URL;
          } else {
            process.env.APP_URL = candidate;
          }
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
        }

        // Valid https:// origin succeeds in production
        const { service, tx } = createMocks();
        process.env.APP_URL = 'https://app.example.com/';
        tx.report.findFirst
          .mockResolvedValueOnce({
            id: 'rep-1',
            displayId: 'BBT-1',
            state: ReportState.TRIAGING,
            stateVersion: 2,
            hunter: { email: 'hunter@research.test' },
          })
          .mockResolvedValueOnce({ id: 'rep-2', displayId: 'BBT-2', state: ReportState.ACCEPTED });

        await service.markReportDuplicate('org-1', 'rep-1', 'user-1', MembershipRole.ORG_DEFENDER, {
          duplicateOfReportId: 'rep-2',
        });
        const payload = JSON.parse(tx.notificationOutbox.create.mock.calls[0][0].data.payloadJson);
        expect(payload.portalUrl).toBe('https://app.example.com/auth/login?report=rep-1');
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevAppUrl !== undefined) {
          process.env.APP_URL = prevAppUrl;
        } else {
          delete process.env.APP_URL;
        }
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

  describe('dispatchPendingOutbox (FR-5.4 & Audit #132/#135/#137 F8 lease)', () => {
    it('claims rows atomically via $queryRaw lease CTE and guards SENT UPDATE WHERE clause on claim_expires_at', async () => {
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
      expect(extractWhereClause(tx.$executeRaw.mock.calls[0] as unknown[])).toContain('claim_expires_at =');
    });

    it('Audit #137 N17: SENT ownership guard returns sent: 0 when Phase 3 $executeRaw matches 0 rows', async () => {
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
      tx.$executeRaw.mockResolvedValueOnce(0);

      const res = await service.dispatchPendingOutbox('org-1', MembershipRole.ORG_OWNER, 10);

      expect(res).toEqual({
        processed: 1,
        sent: 0,
        failed: 0,
        deliveryMode: 'dry_run',
      });
      expect(extractWhereClause(tx.$executeRaw.mock.calls[0] as unknown[])).toContain('claim_expires_at =');
    });

    it('Audit #137 N17: FAILED retry ownership guard checks WHERE claim_expires_at = and returns failed: 0 on lost lease', async () => {
      const { service, tx } = createMocks();
      const prevNodeEnv = process.env.NODE_ENV;
      const prevHost = process.env.EMAIL_HOST;
      process.env.NODE_ENV = 'production';
      process.env.EMAIL_HOST = 'smtp.example.test';
      const sendMail = vi.fn().mockRejectedValueOnce(new Error('SMTP 421 temporary failure'));
      vi.mocked(nodemailer.createTransport).mockReturnValueOnce({ sendMail } as any);
      try {
        tx.$queryRaw.mockResolvedValueOnce([{ id: 'out-fail-stolen' }]);
        tx.notificationOutbox.findMany.mockResolvedValueOnce([
          {
            id: 'out-fail-stolen',
            organizationId: 'org-1',
            eventType: 'REPORT_DUPLICATE',
            recipientEmail: 'sec@acme.test',
            payloadJson: '{"eventType":"REPORT_DUPLICATE"}',
            status: NotificationStatus.PENDING,
            retryCount: 1,
          },
        ]);
        tx.$executeRaw.mockResolvedValueOnce(0);

        const res = await service.deliverPendingOutbox('org-1', 10);

        expect(res).toEqual({
          processed: 1,
          sent: 0,
          failed: 0,
          deliveryMode: 'smtp',
        });
        expect(extractWhereClause(tx.$executeRaw.mock.calls[0] as unknown[])).toContain('claim_expires_at =');
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevHost !== undefined) {
          process.env.EMAIL_HOST = prevHost;
        } else {
          delete process.env.EMAIL_HOST;
        }
      }
    });

    it('Audit #137 N16/N18: configures dnsTimeout/socket timeouts, enforces 20s hard deadline, and aborts AbortSignal on hung SMTP', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'));
      const { service, tx } = createMocks();
      const prevNodeEnv = process.env.NODE_ENV;
      const prevHost = process.env.EMAIL_HOST;
      process.env.NODE_ENV = 'production';
      process.env.EMAIL_HOST = 'smtp.slow.test';
      let capturedSignal: AbortSignal | undefined;
      const sendMail = vi.fn().mockImplementation((opts: any) => {
        capturedSignal = opts.signal;
        return new Promise(() => {
          // Never resolves (simulates trickling/hung SMTP socket)
        });
      });
      vi.mocked(nodemailer.createTransport).mockReturnValueOnce({ sendMail } as any);
      try {
        tx.$queryRaw.mockResolvedValueOnce([{ id: 'out-hung' }]);
        tx.notificationOutbox.findMany.mockResolvedValueOnce([
          {
            id: 'out-hung',
            organizationId: 'org-1',
            eventType: 'REPORT_DUPLICATE',
            recipientEmail: 'sec@acme.test',
            payloadJson: '{"eventType":"REPORT_DUPLICATE"}',
            status: NotificationStatus.PENDING,
            retryCount: 0,
          },
        ]);

        const promise = service.deliverPendingOutbox('org-1', 10);
        await vi.advanceTimersByTimeAsync(20_005);
        const res = await promise;

        expect(nodemailer.createTransport).toHaveBeenCalledWith(
          expect.objectContaining({
            dnsTimeout: 5_000,
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            socketTimeout: 15_000,
          }),
        );
        expect(capturedSignal?.aborted).toBe(true);
        expect(res).toEqual({
          processed: 1,
          sent: 0,
          failed: 1,
          deliveryMode: 'smtp',
        });
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevHost !== undefined) {
          process.env.EMAIL_HOST = prevHost;
        } else {
          delete process.env.EMAIL_HOST;
        }
      }
    });

    it('Audit #137 N16/N17: defers remaining items past batch safety cutoff and releases owned lease without burning retryCount', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'));
      const { service, tx } = createMocks();
      const prevNodeEnv = process.env.NODE_ENV;
      const prevHost = process.env.EMAIL_HOST;
      process.env.NODE_ENV = 'production';
      process.env.EMAIL_HOST = 'smtp.example.test';
      const sendMail = vi.fn().mockImplementation(async () => {
        // Advance clock past the 9-minute batch hard cutoff (60s before 10-minute lease expiry)
        vi.setSystemTime(new Date('2026-12-21T12:09:05.000Z'));
        return {};
      });
      vi.mocked(nodemailer.createTransport).mockReturnValueOnce({ sendMail } as any);
      try {
        tx.$queryRaw.mockResolvedValueOnce([{ id: 'out-1' }, { id: 'out-2' }]);
        tx.notificationOutbox.findMany.mockResolvedValueOnce([
          {
            id: 'out-1',
            organizationId: 'org-1',
            eventType: 'REPORT_DUPLICATE',
            recipientEmail: 'first@acme.test',
            payloadJson: '{"eventType":"REPORT_DUPLICATE"}',
            status: NotificationStatus.PENDING,
            retryCount: 0,
          },
          {
            id: 'out-2',
            organizationId: 'org-1',
            eventType: 'REPORT_DUPLICATE',
            recipientEmail: 'second@acme.test',
            payloadJson: '{"eventType":"REPORT_DUPLICATE"}',
            status: NotificationStatus.PENDING,
            retryCount: 0,
          },
        ]);
        // Second call (deferred lease release) returns 0 to verify ownership-guarded release path too
        tx.$executeRaw.mockResolvedValueOnce(1).mockResolvedValueOnce(0);

        const res = await service.deliverPendingOutbox('org-1', 10);

        expect(sendMail).toHaveBeenCalledTimes(1);
        expect(res).toEqual({
          processed: 2,
          sent: 1,
          failed: 0,
          deliveryMode: 'smtp',
        });
        expect(tx.$executeRaw).toHaveBeenCalledTimes(2);
        const deferredSql = ((tx.$executeRaw.mock.calls[1] as unknown[])[0] as string[]).join(' ');
        expect(deferredSql).not.toContain('retry_count');
        expect(extractWhereClause(tx.$executeRaw.mock.calls[1] as unknown[])).toContain('claim_expires_at =');
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevHost !== undefined) {
          process.env.EMAIL_HOST = prevHost;
        } else {
          delete process.env.EMAIL_HOST;
        }
      }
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

    it('fails closed outside test mode when EMAIL_HOST is unset without incrementing retryCount and releases owned lease', async () => {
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
        expect(extractWhereClause(tx.$executeRaw.mock.calls[0] as unknown[])).toContain('claim_expires_at =');
      } finally {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevHost !== undefined) process.env.EMAIL_HOST = prevHost;
      }
    });
  });
});
