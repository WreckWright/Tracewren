import { describe, it, expect, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { HunterReportsController } from './hunter-reports.controller.js';

describe('HunterReportsController (FR-1.3 / FR-8.2c)', () => {
  it('binds caller identity via withUserContext + raw session token (Bearer or cookie) and maps rows', async () => {
    const createdAt = new Date('2026-12-21T10:00:00.000Z');
    const updatedAt = new Date('2026-12-21T11:00:00.000Z');
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([
        {
          id: 'rep-1',
          display_id: 'ACME-01',
          organization_id: 'org-1',
          program_id: 'prog-1',
          program_slug: 'acme-web',
          program_name: 'Acme Web',
          state: 'TRIAGING',
          state_version: 2,
          operational_label: 'XSS',
          cvss_score: '7.4',
          title_ciphertext: '-----BEGIN PGP MESSAGE-----\nTITLE\n-----END PGP MESSAGE-----',
          encrypted_payload: '-----BEGIN PGP MESSAGE-----\nBODY\n-----END PGP MESSAGE-----',
          created_at: createdAt,
          updated_at: updatedAt,
        },
      ]),
    };
    const prisma = {
      withUserContext: vi.fn(async (_userId: string, fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
    };

    const controller = new HunterReportsController(prisma as any);
    const userId = '11111111-1111-4111-8111-111111111111';

    const fromBearer = await controller.listMyReports(userId, {
      headers: { authorization: 'Bearer raw-session-token-abc' },
    } as any);
    expect(prisma.withUserContext).toHaveBeenCalledWith(userId, expect.any(Function));
    expect(fromBearer).toHaveLength(1);
    expect(fromBearer[0].cvssScore).toBe(7.4);

    const fromCookie = await controller.listMyReports(userId, {
      headers: { cookie: 'other=1; caulvyn_session=raw-cookie-token-xyz' },
    } as any);
    expect(fromCookie).toHaveLength(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('rejects requests without a raw session token', async () => {
    const prisma = { withUserContext: vi.fn() };
    const controller = new HunterReportsController(prisma as any);
    await expect(controller.listMyReports('11111111-1111-4111-8111-111111111111', { headers: {} } as any)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.withUserContext).not.toHaveBeenCalled();
  });
});
