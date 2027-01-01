import { ForbiddenException, Injectable } from '@nestjs/common';
import { isResearcherVisible } from '../attachments/file-areas.js';
import { PrismaService } from '../database/prisma.service.js';
import { RESEARCHER_REPORT_SELECT } from '../reports/researcher-actions.js';

/** Small pages: a hosted function may answer with a few megabytes at most, and a sealed text can be large. */
const REPORTS_PER_PAGE = 5;
const MESSAGES_PER_PAGE = 10;

/**
 * GDPR Art. 15 / 20: the reports and messages in a person's export. Every text is returned sealed, exactly as it is
 * stored. Only the person's own browser can open it.
 */
@Injectable()
export class AccountExportService {
  constructor(private readonly prisma: PrismaService) {}

  /** Reports this person sent while signed in, with what a researcher may see of them. PostgreSQL proves whose they are. */
  async reports(userId: string, rawSessionToken: string, after?: string) {
    const found = await this.prisma.withUserContext(userId, (tx) =>
      tx.$queryRaw<Array<{ report_id: string; organization_id: string }>>`
        SELECT report_id, organization_id FROM bbt_core.fn_hunter_report_ids(${rawSessionToken}, ${after ?? null}::uuid, ${REPORTS_PER_PAGE + 1}::int)`,
    );
    const page = found.slice(0, REPORTS_PER_PAGE);
    const items = [];
    for (const { report_id: id, organization_id: organizationId } of page) {
      const report = await this.prisma.withTenantContext(organizationId, (tx) =>
        tx.report.findFirst({
          where: { id, organizationId, hunterId: userId },
          select: {
            ...RESEARCHER_REPORT_SELECT,
            attachments: { orderBy: { createdAt: 'asc' }, select: { id: true, area: true, originalFilenameCiphertext: true, mimeType: true, fileBytes: true, ciphertextSha256: true, createdAt: true } },
          },
        }),
      );
      if (!report) continue;
      const { attachments, ...rest } = report;
      items.push({
        ...rest,
        files: attachments.filter((a) => isResearcherVisible(a.area)).map(({ area: _area, ...a }) => ({ ...a, fileBytes: Number(a.fileBytes) })),
      });
    }
    return { items, next: found.length > REPORTS_PER_PAGE ? page[page.length - 1].report_id : null };
  }

  /** Messages this person wrote as a member of one workspace. What others wrote there belongs to the workspace. */
  async messages(userId: string, organizationId: string, after?: string) {
    const member = await this.prisma.withUserContext(userId, (tx) =>
      tx.userMembership.count({ where: { userId, organizationId, status: 'ACTIVE' } }),
    );
    if (member === 0) throw new ForbiddenException('Active membership in this organization is required.');
    const rows = await this.prisma.withTenantContext(organizationId, (tx) =>
      tx.discussionMessage.findMany({
        where: { senderUserId: userId, report: { organizationId }, ...(after ? { id: { gt: after } } : {}) },
        orderBy: { id: 'asc' },
        take: MESSAGES_PER_PAGE + 1,
        select: { id: true, reportId: true, lane: true, encryptedBody: true, createdAt: true, report: { select: { displayId: true } } },
      }),
    );
    const page = rows.slice(0, MESSAGES_PER_PAGE);
    return {
      items: page.map(({ report, ...m }) => ({ ...m, organizationId, reportNumber: report.displayId })),
      next: rows.length > MESSAGES_PER_PAGE ? page[page.length - 1].id : null,
    };
  }
}
