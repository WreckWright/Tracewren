import { Controller, Get, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { PrismaService } from '../database/prisma.service.js';

interface HunterReportDefinerRow {
  id: string;
  display_id: string | null;
  organization_id: string;
  program_id: string;
  program_slug: string;
  program_name: string;
  state: string;
  state_version: number;
  operational_label: string;
  cvss_score: number | string | null;
  title_ciphertext: string;
  encrypted_payload: string;
  created_at: Date;
  updated_at: Date;
}

/**
 * Registered-hunter self-service report list (FR-1.3 / FR-8.2c).
 * Binds caller identity strictly in-database via `withUserContext(userId)` + active
 * `sessions.token_hash` verification inside `bbt_core.fn_list_hunter_reports(TEXT)`.
 */
@Controller('v1/hunter')
@UseGuards(SessionAuthGuard)
export class HunterReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('reports')
  async listMyReports(@CurrentUser('id') userId: string, @Req() req: Request) {
    const tokenHash = (req as { session?: { tokenHash?: string } }).session?.tokenHash;
    if (!tokenHash) {
      throw new UnauthorizedException('Active session hash is required to list hunter reports.');
    }
    const rows = await this.prisma.withUserContext(userId, (tx) =>
      tx.$queryRaw<HunterReportDefinerRow[]>`
        SELECT * FROM bbt_core.fn_list_hunter_reports(${tokenHash})
      `,
    );
    return rows.map((row) => ({
      id: row.id,
      displayId: row.display_id,
      organizationId: row.organization_id,
      programId: row.program_id,
      programSlug: row.program_slug,
      programName: row.program_name,
      state: row.state,
      stateVersion: row.state_version,
      operationalLabel: row.operational_label,
      cvssScore: row.cvss_score === null || row.cvss_score === undefined ? null : Number(row.cvss_score),
      titleCiphertext: row.title_ciphertext,
      encryptedPayload: row.encrypted_payload,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
    }));
  }
}
