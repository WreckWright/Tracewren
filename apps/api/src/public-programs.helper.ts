import type { PrismaService } from './database/prisma.service.js';

interface PublicProgramDefinerRow {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  visibility: string;
  policy_markdown: string;
  created_at: Date;
  org_id: string;
  org_name: string;
  org_slug: string;
  org_domain: string | null;
  org_domain_verified: boolean;
  active_reports_count: bigint | number;
  defenders_count: bigint | number;
}

function mapPublicProgramRow(row: PublicProgramDefinerRow) {
  return {
    id: row.id,
    organizationId: row.organization_id,
    name: row.name,
    slug: row.slug,
    visibility: row.visibility,
    policyMarkdown: row.policy_markdown,
    createdAt: row.created_at,
    organization: {
      id: row.org_id,
      name: row.org_name,
      slug: row.org_slug,
      domain: row.org_domain,
      domainVerified: row.org_domain_verified,
    },
    activeReportsCount: Number(row.active_reports_count ?? 0),
    defendersCount: Number(row.defenders_count ?? 0),
  };
}

/**
 * BYP-018 / FR-8.2c: Reads PUBLIC programs via hardened SECURITY DEFINER function
 * owned by bbt_fn_owner so bbt_app_runtime works under FORCE RLS without exposing
 * private programs or swallowing database failures.
 */
export async function fetchPublicPrograms(prisma: PrismaService): Promise<ReturnType<typeof mapPublicProgramRow>[]> {
  const rows = await prisma.$queryRaw<PublicProgramDefinerRow[]>`
    SELECT * FROM bbt_core.fn_list_public_programs()
  `;
  return rows.map(mapPublicProgramRow);
}

/**
 * BYP-018 / FR-8.2c: Fetches a single PUBLIC program by slug via SECURITY DEFINER.
 * Propagates database errors instead of masking them as null.
 */
export async function fetchPublicProgramBySlug(
  prisma: PrismaService,
  slug: string,
): Promise<ReturnType<typeof mapPublicProgramRow> | null> {
  const cleanSlug = slug.toLowerCase().trim();
  if (!cleanSlug) return null;
  const rows = await prisma.$queryRaw<PublicProgramDefinerRow[]>`
    SELECT * FROM bbt_core.fn_get_public_program_by_slug(${cleanSlug})
  `;
  return rows[0] ? mapPublicProgramRow(rows[0]) : null;
}
