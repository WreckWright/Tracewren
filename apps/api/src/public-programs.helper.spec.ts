import { describe, it, expect, vi } from 'vitest';
import { fetchPublicPrograms, fetchPublicProgramBySlug } from './public-programs.helper.js';

describe('public-programs.helper', () => {
  it('maps public programs with and without _count and handles DB failures', async () => {
    const now = new Date('2026-12-01T00:00:00Z');
    const prisma = {
      program: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            {
              id: 'p-1',
              organizationId: 'org-1',
              name: 'Public Web',
              slug: 'public-web',
              visibility: 'PUBLIC',
              policyMarkdown: '# Policy',
              createdAt: now,
              organization: { id: 'org-1', name: 'Acme', slug: 'acme', domain: 'acme.com', domainVerified: true },
              _count: { reports: 5, defenders: 3 },
            },
            {
              id: 'p-2',
              organizationId: 'org-2',
              name: 'No Counts',
              slug: 'no-counts',
              visibility: 'PUBLIC',
              policyMarkdown: '',
              createdAt: now,
              organization: { id: 'org-2', name: 'Beta', slug: 'beta', domain: null, domainVerified: false },
            },
          ])
          .mockRejectedValueOnce(new Error('db unavailable')),
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({
            id: 'p-1',
            organizationId: 'org-1',
            name: 'Public Web',
            slug: 'public-web',
            visibility: 'PUBLIC',
            policyMarkdown: '# Policy',
            createdAt: now,
            organization: { id: 'org-1', name: 'Acme', slug: 'acme', domain: 'acme.com', domainVerified: true },
            _count: { reports: 2, defenders: 1 },
          })
          .mockResolvedValueOnce(null)
          .mockRejectedValueOnce(new Error('db error')),
      },
    };

    const all = await fetchPublicPrograms(prisma as any);
    expect(all).toHaveLength(2);
    expect(all[0].activeReportsCount).toBe(5);
    expect(all[0].defendersCount).toBe(3);
    expect(all[1].activeReportsCount).toBe(0);
    expect(all[1].defendersCount).toBe(1);

    expect(await fetchPublicPrograms(prisma as any)).toEqual([]);

    const one = await fetchPublicProgramBySlug(prisma as any, '  Public-Web  ');
    expect(one?.slug).toBe('public-web');
    expect(await fetchPublicProgramBySlug(prisma as any, 'missing')).toBeNull();
    expect(await fetchPublicProgramBySlug(prisma as any, 'error-slug')).toBeNull();
  });
});
