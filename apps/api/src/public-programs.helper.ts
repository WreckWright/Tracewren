import type { PrismaService } from './database/prisma.service.js';

/**
 * FR-1.5a / FR-2.4 public program discovery. Public pages carry no tenant context, so under FORCE RLS
 * the runtime role reads programs only through bbt_core.fn_public_program_directory, which returns
 * public-safe columns of PUBLIC programs of onboarded organizations (no report or member counts).
 */
interface DirectoryRow {
  program_id: string;
  organization_id: string;
  name: string;
  slug: string;
  policy_markdown: string;
  in_scope_assets: string[] | null;
  out_of_scope_assets: string[] | null;
  created_at: Date;
  org_name: string;
  org_slug: string;
  org_domain: string | null;
  org_domain_verified: boolean;
}

export interface PublicProgram {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  visibility: 'PUBLIC';
  policyMarkdown: string;
  inScope: string[];
  outOfScope: string[];
  createdAt: Date;
  organization: { id: string; name: string; slug: string; domain: string | null; domainVerified: boolean };
}

export function mapDirectoryRow(row: DirectoryRow): PublicProgram {
  return {
    id: row.program_id,
    organizationId: row.organization_id,
    name: row.name,
    slug: row.slug,
    visibility: 'PUBLIC',
    policyMarkdown: row.policy_markdown,
    inScope: row.in_scope_assets ?? [],
    outOfScope: row.out_of_scope_assets ?? [],
    createdAt: row.created_at,
    organization: {
      id: row.organization_id,
      name: row.org_name,
      slug: row.org_slug,
      domain: row.org_domain,
      domainVerified: row.org_domain_verified,
    },
  };
}

export async function fetchPublicPrograms(prisma: PrismaService): Promise<PublicProgram[]> {
  const rows = await prisma.$queryRaw<DirectoryRow[]>`SELECT * FROM bbt_core.fn_public_program_directory(NULL)`;
  return rows.map(mapDirectoryRow);
}

export async function fetchPublicProgramBySlug(prisma: PrismaService, slug: string): Promise<PublicProgram | null> {
  const clean = typeof slug === 'string' ? slug.toLowerCase().trim() : '';
  if (!clean) return null;
  const rows = await prisma.$queryRaw<DirectoryRow[]>`SELECT * FROM bbt_core.fn_public_program_directory(${clean})`;
  return rows[0] ? mapDirectoryRow(rows[0]) : null;
}
