import { describe, it, expect, vi } from 'vitest';
import { HunterReportsController } from './hunter-reports.controller.js';

describe('HunterReportsController (FR-1.3 / FR-8.2c)', () => {
  it('queries bbt_core.fn_list_hunter_reports with authenticated userId and maps rows', async () => {
    const createdAt = new Date('2026-12-21T10:00:00.000Z');
    const updatedAt = new Date('2026-12-21T11:00:00.000Z');
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValueOnce([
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

    const controller = new HunterReportsController(prisma as any);
    const result = await controller.listMyReports('11111111-1111-4111-8111-111111111111');

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      {
        id: 'rep-1',
        displayId: 'ACME-01',
        organizationId: 'org-1',
        programId: 'prog-1',
        programSlug: 'acme-web',
        programName: 'Acme Web',
        state: 'TRIAGING',
        stateVersion: 2,
        operationalLabel: 'XSS',
        cvssScore: 7.4,
        titleCiphertext: '-----BEGIN PGP MESSAGE-----\nTITLE\n-----END PGP MESSAGE-----',
        encryptedPayload: '-----BEGIN PGP MESSAGE-----\nBODY\n-----END PGP MESSAGE-----',
        createdAt: '2026-12-21T10:00:00.000Z',
        updatedAt: '2026-12-21T11:00:00.000Z',
      },
    ]);
  });
});
