import { describe, it, expect, vi } from 'vitest';
import { fetchPublicPrograms, fetchPublicProgramBySlug } from './public-programs.helper.js';

describe('public-programs.helper (BYP-018 / FR-8.2c)', () => {
  it('maps SECURITY DEFINER rows and propagates database errors instead of swallowing them', async () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const prisma = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'p-1',
            organization_id: 'org-1',
            name: 'Public Web',
            slug: 'public-web',
            visibility: 'PUBLIC',
            policy_markdown: '# Policy',
            created_at: now,
            org_id: 'org-1',
            org_name: 'Acme',
            org_slug: 'acme',
            org_domain: 'acme.com',
            org_domain_verified: true,
            active_reports_count: 5n,
            defenders_count: 3n,
          },
          {
            id: 'p-2',
            organization_id: 'org-2',
            name: 'No Counts',
            slug: 'no-counts',
            visibility: 'PUBLIC',
            policy_markdown: '',
            created_at: now,
            org_id: 'org-2',
            org_name: 'Beta',
            org_slug: 'beta',
            org_domain: null,
            org_domain_verified: false,
            active_reports_count: 0n,
            defenders_count: 0n,
          },
        ])
        .mockRejectedValueOnce(new Error('db unavailable'))
        .mockResolvedValueOnce([
          {
            id: 'p-1',
            organization_id: 'org-1',
            name: 'Public Web',
            slug: 'public-web',
            visibility: 'PUBLIC',
            policy_markdown: '# Policy',
            created_at: now,
            org_id: 'org-1',
            org_name: 'Acme',
            org_slug: 'acme',
            org_domain: 'acme.com',
            org_domain_verified: true,
            active_reports_count: 2n,
            defenders_count: 1n,
          },
        ])
        .mockResolvedValueOnce([])
        .mockRejectedValueOnce(new Error('db error')),
    };

    const all = await fetchPublicPrograms(prisma as any);
    expect(all).toHaveLength(2);
    expect(all[0].activeReportsCount).toBe(5);
    expect(all[0].defendersCount).toBe(3);
    expect(all[0].organization.slug).toBe('acme');
    expect(all[1].activeReportsCount).toBe(0);
    expect(all[1].defendersCount).toBe(0);

    await expect(fetchPublicPrograms(prisma as any)).rejects.toThrow('db unavailable');

    const one = await fetchPublicProgramBySlug(prisma as any, '  Public-Web  ');
    expect(one?.slug).toBe('public-web');
    expect(await fetchPublicProgramBySlug(prisma as any, 'missing')).toBeNull();
    expect(await fetchPublicProgramBySlug(prisma as any, '   ')).toBeNull();
    await expect(fetchPublicProgramBySlug(prisma as any, 'error-slug')).rejects.toThrow('db error');
  });
});
