import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from './database/prisma.service.js';
import { OperationalLabel, Prisma, ReportState } from '@prisma/client';
import * as crypto from 'crypto';
import { fetchPublicPrograms, fetchPublicProgramBySlug } from './public-programs.helper.js';
import { validateRemediationEvidence } from './remediation.helper.js';
import { extractOpenPgpV6KeyFingerprintsFromArmor, parseOpenPgpV6EncryptedMessage } from './crypto/openpgp-envelope.helper.js';
import { AuditService } from './audit/audit.service.js';
import { VerifyGithubCommitInput } from './crypto/github-verify.helper.js';
import {
  decryptStoredGithubPat,
  loadOrgGithubConfig,
  persistOrgGithubConfig,
  verifyGithubCommitWithStoredPat,
} from './app-github.helper.js';
import { slaTriageDueFor } from './reports/sla-policy.js';

export function computeReportDisplayId(progNameOrSlug?: string, orgNameOrSlug?: string, seq = 1): string {
  const base = (progNameOrSlug || orgNameOrSlug || 'BBT').trim();
  const parts = base.split(/[\s\-_]+/).filter(Boolean);
  let prefix = '';
  if (parts.length > 1) {
    prefix = parts.map((p) => p[0].toUpperCase()).join('').slice(0, 4);
  } else if (base.length <= 4) {
    prefix = base.toUpperCase();
  } else {
    prefix = base.slice(0, 4).toUpperCase();
  }
  if (base.toLowerCase() === 'taha') prefix = 'TH';
  const num = String(seq).padStart(2, '0');
  return `${prefix}-${num}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  getHello(): string {
    return 'Hello World!';
  }

  private async runWithTenant<T>(
    organizationId: string,
    fn: (tx: PrismaService) => Promise<T>,
  ): Promise<T> {
    if (!organizationId || !UUID_RE.test(organizationId)) {
      throw new BadRequestException('A valid organizationId UUID is required.');
    }
    return this.prisma.withTenantContext(organizationId, (tx) => fn(tx as unknown as PrismaService));
  }

  private async findReportInTx(
    tx: PrismaService,
    reportId: string,
    organizationId: string,
  ): Promise<any> {
    if (!reportId) return null;
    const clean = reportId.trim();

    if (UUID_RE.test(clean)) {
      try {
        const found = await tx.report.findUnique({
          where: { id: clean, organizationId },
          include: { organization: true, program: true, assignedDefender: true },
        });
        if (found) return found;
      } catch {
        // Fallback to displayId/prefix
      }
    }

    try {
      const byDisplayId = await tx.report.findFirst({
        where: {
          organizationId,
          displayId: { equals: clean, mode: 'insensitive' },
        },
        include: { organization: true, program: true, assignedDefender: true },
      });
      if (byDisplayId) return byDisplayId;
    } catch {
      // Fallback to prefix/title
    }

    const prefix = clean.toUpperCase().startsWith('REP-')
      ? clean.substring(4).toLowerCase()
      : clean.toLowerCase();

    if (/^[0-9a-f]{6,32}$/i.test(prefix)) {
      try {
        const matchingReports = await tx.$queryRawUnsafe<any[]>(
          `SELECT id FROM bbt_core.reports WHERE id::text LIKE $1 AND organization_id = $2::uuid LIMIT 1`,
          `${prefix}%`,
          organizationId,
        );
        if (matchingReports.length > 0) {
          return tx.report.findUnique({
            where: { id: matchingReports[0].id, organizationId },
            include: { organization: true, program: true, assignedDefender: true },
          });
        }
      } catch {
        // Fallback
      }
    }

    try {
      return await tx.report.findFirst({
        where: {
          organizationId,
          titleCiphertext: { contains: clean, mode: 'insensitive' },
        },
        include: { organization: true, program: true, assignedDefender: true },
      });
    } catch {
      return null;
    }
  }

  async findReport(reportId: string, organizationId: string): Promise<any> {
    if (!reportId || !organizationId) return null;
    return this.runWithTenant(organizationId, (tx) =>
      this.findReportInTx(tx, reportId, organizationId),
    );
  }

  async getPublicPrograms(): Promise<any[]> {
    return fetchPublicPrograms(this.prisma);
  }

  async getPublicProgramBySlug(slug: string): Promise<any | null> {
    return fetchPublicProgramBySlug(this.prisma, slug);
  }

  async getPrograms(orgId: string): Promise<any[]> {
    if (!orgId) return [];
    try {
      return await this.runWithTenant(orgId, async (tx) => {
        const dbProgs = await tx.program.findMany({
          where: { organizationId: orgId },
          include: {
            organization: { select: { id: true, name: true, slug: true } },
            _count: { select: { reports: true, defenders: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        return dbProgs.map((p) => ({
          id: p.id,
          organizationId: p.organizationId,
          name: p.name,
          slug: p.slug,
          visibility: p.visibility,
          recipientSetVersion: p.recipientSetVersion,
          recoveryPublicKey: p.recoveryPublicKey,
          policyMarkdown: p.policyMarkdown,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          organization: p.organization,
          activeReportsCount: p._count?.reports ?? 0,
          defendersCount: p._count?.defenders ?? 1,
        }));
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to load programs from DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to load organization programs.');
    }
  }

  async createProgram(body: any, userId: string): Promise<{ success: boolean; program: any }> {
    const slug = (body.slug || '').toLowerCase().trim();
    const name = body.name || slug;
    const visibility = body.visibility === 'INVITE_ONLY' ? 'INVITE_ONLY' : 'PUBLIC';
    const policyMarkdown = body.safeHarborPolicy || 'Standard safe harbor terms applied.';
    const targetOrgId = body.organizationId;

    if (!targetOrgId || !UUID_RE.test(targetOrgId)) {
      throw new BadRequestException('A valid organizationId UUID is required.');
    }
    if (!slug) {
      throw new BadRequestException('Program slug is required.');
    }

    await this.assertOrganizationRole(userId, targetOrgId, ['ORG_OWNER', 'ORG_ADMIN']);

    try {
      const prog = await this.runWithTenant(targetOrgId, (tx) =>
        tx.program.create({
          data: {
            organizationId: targetOrgId,
            name,
            slug,
            visibility,
            recoveryPublicKey: body.recoveryPublicKey || 'Curve25519-Offline-Recovery-Key',
            policyMarkdown,
          },
        }),
      );
      this.logger.log(`Created program [${prog.slug}] in database for tenant [${targetOrgId}]`);
      return { success: true, program: prog };
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to create program in DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to persist program.');
    }
  }

  async getDefenders(orgId: string): Promise<any[]> {
    if (!orgId || !UUID_RE.test(orgId)) return [];
    try {
      return await this.runWithTenant(orgId, async (tx) => {
        const [defenders, reportCounts] = await Promise.all([
          tx.programDefender.findMany({
            where: { organizationId: orgId, isActive: true },
            include: {
              user: {
                select: {
                  id: true,
                  fullName: true,
                  email: true,
                  memberships: {
                    where: { organizationId: orgId },
                    select: { role: true },
                  },
                },
              },
              program: {
                select: { id: true, name: true, slug: true },
              },
            },
            orderBy: { assignedAt: 'asc' },
          }),
          tx.report.groupBy({
            by: ['assignedDefenderId'],
            where: { organizationId: orgId },
            _count: { _all: true },
          }),
        ]);

        const assignedMap = new Map<string, number>();
        for (const item of reportCounts) {
          if (item.assignedDefenderId) {
            assignedMap.set(item.assignedDefenderId, item._count._all);
          }
        }

        return defenders.map((d) => {
          const orgRole = d.user?.memberships?.[0]?.role;
          let role = 'TRIAGER';
          if (orgRole === 'ORG_OWNER') role = 'ORG_OWNER';
          else if (orgRole === 'ORG_ADMIN') role = 'ORG_ADMIN';
          else if (d.role === 'LEAD_TRIAGER') role = 'LEAD_TRIAGER';
          else if (d.role === 'REVIEWER') role = 'REVIEWER';
          else if (d.role === 'REMEDIATOR') role = 'REMEDIATOR';

          return {
            id: d.id,
            userId: d.userId,
            name: d.user?.fullName || d.user?.email.split('@')[0] || 'Defender',
            email: d.user?.email || '',
            role,
            programName: d.program?.name || 'Security Program',
            programSlug: d.program?.slug || '',
            keyStatus: 'Curve25519 Active Key',
            keyFingerprint: `sha256:${d.id.replace(/-/g, '').substring(0, 16)}`,
            activeReportsAssigned: d.userId ? assignedMap.get(d.userId) || 0 : 0,
            avatarColor: orgRole === 'ORG_OWNER' ? 'teal' : 'blue',
          };
        });
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to load defenders from DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to load organization defenders.');
    }
  }

  async getReports(orgId: string): Promise<any[]> {
    if (!orgId || !UUID_RE.test(orgId)) return [];
    try {
      return await this.runWithTenant(orgId, async (tx) => {
        const reports = await tx.report.findMany({
          where: { organizationId: orgId },
          include: {
            program: { select: { id: true, name: true, slug: true } },
            assignedDefender: { select: { id: true, fullName: true, email: true } },
            hunter: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
        });

        let defaultDefenderName = 'Organization owner';
        try {
          const leadDef = await tx.programDefender.findFirst({
            where: { organizationId: orgId, isActive: true },
            include: { user: true },
            orderBy: { assignedAt: 'asc' },
          });
          if (leadDef?.user) {
            defaultDefenderName = leadDef.user.fullName || leadDef.user.email;
          }
        } catch {
          // Non-fatal fallback label
        }

        const usedIds = new Set(reports.map((r) => r.displayId).filter(Boolean) as string[]);
        return reports.map((r) => {
          const cvssNum = r.cvssScore ? Number(r.cvssScore) : 6.5;
          let severity: 'Critical' | 'High' | 'Medium' | 'Low' = 'Medium';
          if (cvssNum >= 9.0) severity = 'Critical';
          else if (cvssNum >= 7.0) severity = 'High';
          else if (cvssNum >= 4.0) severity = 'Medium';
          else severity = 'Low';

          let status: 'Retest pending' | 'Triaged' | 'Resolved' | 'Under review' = 'Under review';
          if (r.state === ReportState.ACCEPTED) status = 'Triaged';
          else if (r.state === ReportState.RETEST_PENDING || r.state === ReportState.FIX_PROPOSED) status = 'Retest pending';
          else if (r.state === ReportState.VERIFIED_INTERNAL || r.state === ReportState.VERIFIED_RESEARCHER) status = 'Resolved';

          const assignedName = r.assignedDefender
            ? r.assignedDefender.fullName || r.assignedDefender.email
            : defaultDefenderName;

          let stringId = r.displayId;
          if (!stringId) {
            let seq = 1;
            stringId = computeReportDisplayId(r.program?.name || r.program?.slug, orgId, seq);
            while (usedIds.has(stringId)) {
              seq++;
              stringId = computeReportDisplayId(r.program?.name || r.program?.slug, orgId, seq);
            }
            usedIds.add(stringId);
          }

          return {
            id: stringId,
            reportId: stringId,
            uuid: r.id,
            title: r.titleCiphertext,
            summary: r.encryptedPayload,
            severity,
            cvss: cvssNum,
            status,
            state: r.state,
            bounty: severity === 'Critical' ? '$3,000' : severity === 'High' ? '$2,000' : severity === 'Medium' ? '$1,000' : '$400',
            environment: 'Production',
            version: 'v0.8.4',
            assignedDefender: assignedName,
            assignedDefenderId: r.assignedDefenderId,
            assignedDefenderEmail: r.assignedDefender?.email,
            targetAsset: r.assetScope || 'api.bugbountytracker.local',
            programSlug: r.program?.slug || 'security',
            reporter: r.reporterLabel
              ? r.reporterLabel
              : r.hunter
              ? r.hunter.fullName || r.hunter.email
              : 'Anonymous Researcher',
            createdAt: r.createdAt.toLocaleDateString(),
            updatedAt: r.updatedAt ? r.updatedAt.toLocaleDateString() : 'Just now',
          };
        });
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to load reports from DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to load organization reports.');
    }
  }

  async createReport(body: any): Promise<{ success: boolean; report: any }> {
    const targetOrgId = body.organizationId;
    if (!targetOrgId || !UUID_RE.test(targetOrgId)) {
      throw new BadRequestException('A valid organizationId UUID is required.');
    }

    try {
      return await this.runWithTenant(targetOrgId, async (tx) => {
        let program = null;
        if (body.programSlug) {
          program = await tx.program.findFirst({
            where: { organizationId: targetOrgId, slug: body.programSlug },
          });
        }
        if (!program) {
          program = await tx.program.findFirst({
            where: { organizationId: targetOrgId },
          });
        }
        if (!program) {
          throw new NotFoundException('No active program found for this organization.');
        }

        const cvssVal = body.cvss !== undefined ? Number(body.cvss) : 6.5;
        let label: OperationalLabel = OperationalLabel.UNSPECIFIED_SECURITY_DEFECT;
        if (body.severity === 'Critical') label = OperationalLabel.AUTHENTICATION_BYPASS;
        else if (body.severity === 'High') label = OperationalLabel.REMOTE_CODE_EXECUTION;
        else if (body.severity === 'Medium') label = OperationalLabel.INJECTION_VULNERABILITY;

        const title = (body.title || 'Untitled Security Report').trim();
        const summary = (body.summary || '').trim();
        const digest = crypto.createHash('sha256').update(summary).digest('hex');

        let assignedUserId: string | null = null;
        if (body.assignedDefenderEmail) {
          const defUser = await tx.user.findUnique({
            where: { email: body.assignedDefenderEmail.toLowerCase().trim() },
          });
          if (defUser) {
            const memberCheck = await tx.userMembership.findFirst({
              where: { userId: defUser.id, organizationId: targetOrgId, status: 'ACTIVE' },
              select: { userId: true } satisfies Prisma.UserMembershipSelect,
            });
            if (memberCheck) assignedUserId = defUser.id;
          }
        }
        if (!assignedUserId) {
          const leadProgDef = await tx.programDefender.findFirst({
            where: { programId: program.id, isActive: true },
            orderBy: { assignedAt: 'asc' },
          });
          if (leadProgDef) assignedUserId = leadProgDef.userId;
        }

        const existingCount = await tx.report.count({ where: { programId: program.id } });
        let seq = existingCount + 1;
        let displayId = computeReportDisplayId(program.name || program.slug, body.orgSlug || program.slug, seq);
        while (await tx.report.findFirst({ where: { displayId } }).catch(() => null)) {
          seq++;
          displayId = computeReportDisplayId(program.name || program.slug, body.orgSlug || program.slug, seq);
        }

        let created: any = null;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          try {
            created = await tx.report.create({
              data: {
                organizationId: targetOrgId,
                programId: program.id,
                displayId,
                reporterLabel: body.reporter
                  ? String(body.reporter).trim()
                  : body.hunterId
                  ? undefined
                  : 'Anonymous Researcher',
                hunterId: body.hunterId || undefined,
                operationalLabel: label,
                assetScope: (body.targetAsset || `https://${program.slug}.bugbountytracker.local/api`).trim(),
                cvssScore: cvssVal,
                cvssSuggested: cvssVal,
                slaTriageDue: slaTriageDueFor(cvssVal, new Date()),
                cvssVector: body.cvssVector || 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
                titleCiphertext: title,
                encryptedPayload: summary,
                payloadBodySha256: digest,
                state: ReportState.NEW,
                assignedDefenderId: assignedUserId,
              },
              include: { program: true, assignedDefender: true },
            });
            break;
          } catch (createErr: any) {
            if (createErr?.code === 'P2002' && attempt < 4) {
              seq += 1;
              displayId = computeReportDisplayId(program.name || program.slug, body.orgSlug || program.slug, seq);
              continue;
            }
            throw createErr;
          }
        }

        this.logger.log(`Created report [${created.id}] (displayId: ${displayId}) for program [${program.slug}] in DB`);
        const assignedName = created.assignedDefender
          ? created.assignedDefender.fullName || created.assignedDefender.email
          : 'Unassigned';

        return {
          success: true,
          report: {
            id: displayId,
            reportId: displayId,
            uuid: created.id,
            title: created.titleCiphertext,
            summary: created.encryptedPayload,
            severity: body.severity || 'Medium',
            cvss: cvssVal,
            status: 'Under review',
            state: created.state,
            bounty: body.severity === 'Critical' ? '$3,000' : body.severity === 'High' ? '$2,000' : body.severity === 'Medium' ? '$1,000' : '$400',
            environment: 'Production',
            version: 'v0.8.4',
            assignedDefender: assignedName,
            assignedDefenderId: created.assignedDefenderId,
            assignedDefenderEmail: created.assignedDefender?.email,
            targetAsset: created.assetScope,
            programSlug: program.slug,
            reporter: created.reporterLabel || 'Anonymous Researcher',
            createdAt: created.createdAt.toLocaleDateString(),
            updatedAt: 'Just now',
          },
        };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to create report in DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to persist report.');
    }
  }

  async getDiscussions(reportId: string, organizationId: string): Promise<any[]> {
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const report = await this.findReportInTx(tx, reportId, organizationId);
        if (!report) return [];
        const msgs = await tx.discussionMessage.findMany({
          where: { reportId: report.id },
          include: {
            senderUser: {
              include: {
                memberships: { where: { organizationId: report.organizationId } },
                assignedPrograms: { where: { programId: report.programId } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        });

        return msgs.map((m) => {
          let roleLabel = 'Program Triager';
          if (m.senderActorType === 'HUNTER') {
            roleLabel = 'Security Researcher';
          } else {
            const orgRole = m.senderUser?.memberships?.[0]?.role;
            const progRole = m.senderUser?.assignedPrograms?.[0]?.role;
            if (orgRole === 'ORG_OWNER') roleLabel = 'Organization Owner';
            else if (orgRole === 'ORG_ADMIN') roleLabel = 'Organization Admin';
            else if (progRole === 'LEAD_TRIAGER') roleLabel = 'Lead Triager';
            else if (progRole === 'REVIEWER') roleLabel = 'Code Reviewer';
            else if (progRole === 'REMEDIATOR') roleLabel = 'Remediation Engineer';
          }

          const displayId = report.displayId || reportId;
          return {
            id: m.id,
            reportId: displayId,
            reportDisplayId: displayId,
            reportUuid: report.id,
            reportTitle: report.titleCiphertext,
            senderName:
              m.senderUser?.fullName ||
              m.senderUser?.email?.split('@')[0] ||
              (m.senderActorType === 'HUNTER' ? 'Researcher' : 'Defender'),
            senderRole: roleLabel,
            senderActorType: m.senderActorType,
            lane: m.lane,
            content: m.encryptedBody,
            createdAt:
              m.createdAt.toLocaleDateString() +
              ' ' +
              m.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            isEncrypted: true,
          };
        });
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to load discussions: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to load discussions.');
    }
  }

  async postDiscussion(
    reportId: string,
    body: any,
    organizationId: string,
  ): Promise<{ success: boolean; message: any }> {
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const report = await this.findReportInTx(tx, reportId, organizationId);
        if (!report) {
          throw new NotFoundException(`Report ${reportId} not found.`);
        }
        if (body.recipientSetVersion !== report.program.recipientSetVersion) {
          throw new ConflictException('STALE_RECIPIENT_SET_VERSION');
        }

        const content = typeof body.content === 'string' ? body.content.trim() : '';
        if (!content.includes('-----BEGIN PGP MESSAGE-----')) {
          throw new BadRequestException('Discussion messages must be OpenPGP v6 encrypted in the browser.');
        }
        let digest: string;
        let recipientFingerprints: string[];
        try {
          const envelope = parseOpenPgpV6EncryptedMessage(content);
          digest = envelope.seipdv2BodySha256;
          recipientFingerprints = envelope.recipientFingerprints;
        } catch {
          throw new BadRequestException('Discussion message must contain an OpenPGP v6 PKESK and SEIPDv2 envelope.');
        }
        if (body.lane !== 'REVIEWER_INTERNAL' && body.lane !== 'RESEARCHER_ORG') {
          throw new BadRequestException('Discussion lane must be explicitly selected.');
        }
        const lane = body.lane;
        const allowedRecipientGroups: string[][] = [];
        const addKeyRecipients = (armor: string) => {
          const info = extractOpenPgpV6KeyFingerprintsFromArmor(armor);
          const encryptionFingerprints = info.subkeyFingerprints.length
            ? info.subkeyFingerprints
            : [info.primaryFingerprint];
          allowedRecipientGroups.push(encryptionFingerprints);
        };
        if (report.program.recoveryPublicKey) {
          addKeyRecipients(report.program.recoveryPublicKey);
        }
        const activeDefenders = await tx.programDefender.findMany({
          where: { programId: report.programId, organizationId, isActive: true },
          select: {
            user: { select: { keys: { where: { isActive: true }, select: { publicKeyArmor: true } } } },
          },
        });
        for (const defender of activeDefenders) {
          for (const key of defender.user?.keys ?? []) {
            if (key.publicKeyArmor) {
              addKeyRecipients(key.publicKeyArmor);
            }
          }
        }
        if (lane === 'RESEARCHER_ORG') {
          if (!report.guestPublicKey) throw new BadRequestException('Researcher-lane message requires the report guest key.');
          addKeyRecipients(report.guestPublicKey);
        }
        const actualRecipients = new Set(recipientFingerprints);
        if (
          allowedRecipientGroups.length === 0 ||
          actualRecipients.size !== recipientFingerprints.length ||
          actualRecipients.size !== allowedRecipientGroups.length ||
          [...actualRecipients].some((fingerprint) => !allowedRecipientGroups.some((group) => group.includes(fingerprint))) ||
          allowedRecipientGroups.some((group) => !group.some((fingerprint) => actualRecipients.has(fingerprint)))
        ) {
          throw new BadRequestException('Discussion message recipient fingerprints do not match the selected lane and current program key set.');
        }
        const actorType = 'DEFENDER';
        const senderUserId = body.userId || null;

        const created = await tx.discussionMessage.create({
          data: {
            reportId: report.id,
            lane,
            senderActorType: actorType,
            senderUserId,
            encryptedBody: content,
            bodySha256: digest,
          },
        });

        let resolvedName = 'Workspace Defender';
        let resolvedRole = 'Program Triager';
        if (senderUserId && typeof tx.user?.findUnique === 'function') {
          const sender = await tx.user.findUnique({
            where: { id: senderUserId },
            include: {
              memberships: { where: { organizationId: report.organizationId } },
              assignedPrograms: { where: { programId: report.programId } },
            },
          });
          if (sender) {
            resolvedName = sender.fullName || sender.email?.split('@')[0] || resolvedName;
            const orgRole = sender.memberships?.[0]?.role;
            const progRole = sender.assignedPrograms?.[0]?.role;
            resolvedRole =
              orgRole === 'ORG_OWNER'
                ? 'Organization Owner'
                : orgRole === 'ORG_ADMIN'
                ? 'Organization Admin'
                : progRole === 'LEAD_TRIAGER'
                ? 'Lead Triager'
                : progRole === 'REVIEWER'
                ? 'Code Reviewer'
                : progRole === 'REMEDIATOR'
                ? 'Remediation Engineer'
                : 'Program Triager';
          }
        }

        await this.auditService.appendEvent({
          organizationId,
          organizationSlug: report.organization.slug,
          actorType: 'DEFENDER',
          actorUserId: senderUserId,
          actorRoleCategory: resolvedRole,
          action: 'DISCUSSION_MESSAGE_POSTED',
          targetEntityType: 'DISCUSSION_MESSAGE',
          targetEntityId: created.id,
          reportId: report.id,
          evidencePayloadSha256: digest,
        }, tx as unknown as Prisma.TransactionClient);

        const displayId = report.displayId || reportId;
        return {
          success: true,
          message: {
            id: created.id,
            reportId: displayId,
            reportDisplayId: displayId,
            reportUuid: report.id,
            reportTitle: report.titleCiphertext,
            senderName: resolvedName,
            senderRole: resolvedRole,
            senderActorType: actorType,
            lane,
            content,
            createdAt: 'Just now',
            isEncrypted: true,
          },
        };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to save discussion in DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to persist discussion message.');
    }
  }

  async assignDefender(
    reportId: string,
    body: any,
    organizationId: string,
  ): Promise<{ success: boolean; report: any }> {
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const report = await this.findReportInTx(tx, reportId, organizationId);
        if (!report) {
          throw new NotFoundException(`Report ${reportId} not found.`);
        }

        let targetUserId = body.defenderId;
        if (!targetUserId && body.defenderEmail) {
          const user = await tx.user.findUnique({
            where: { email: body.defenderEmail.toLowerCase().trim() },
          });
          if (user) targetUserId = user.id;
        }

        let updated = report;
        if (targetUserId) {
          const assigneeMembership = await tx.userMembership.findFirst({
            where: { userId: targetUserId, organizationId, status: 'ACTIVE' },
            select: { userId: true } satisfies Prisma.UserMembershipSelect,
          });
          if (!assigneeMembership) {
            throw new ForbiddenException('Assigned defender must be an active member of this organization.');
          }
          updated = await tx.report.update({
            where: { id: report.id },
            data: { assignedDefenderId: targetUserId },
            include: { program: true, assignedDefender: true },
          });
        }

        const assignedName = updated.assignedDefender
          ? updated.assignedDefender.fullName || updated.assignedDefender.email
          : body.defenderName || 'Unassigned';

        return {
          success: true,
          report: {
            id: updated.id,
            reportId: `REP-${updated.id.substring(0, 8).toUpperCase()}`,
            assignedDefender: assignedName,
            assignedDefenderId: updated.assignedDefenderId,
            assignedDefenderEmail: updated.assignedDefender?.email,
          },
        };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to assign defender: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to assign defender.');
    }
  }

  async revokeDefender(
    defenderId: string,
    organizationId: string,
    userId: string,
  ): Promise<{ success: boolean; message: string }> {
    await this.assertOrganizationRole(userId, organizationId, ['ORG_OWNER', 'ORG_ADMIN']);
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const def = await tx.programDefender.findFirst({
          where: { id: defenderId, organizationId },
        });
        if (!def) {
          throw new NotFoundException(`Defender ${defenderId} not found in organization.`);
        }
        await tx.programDefender.update({
          where: { id: defenderId },
          data: { isActive: false },
        });
        this.logger.log(`Deactivated defender [${defenderId}]`);
        return { success: true, message: 'Defender access revoked in database.' };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to revoke defender in DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to revoke defender.');
    }
  }

  async patchCvss(
    reportId: string,
    body: any,
    organizationId: string,
  ): Promise<{ success: boolean; report: any }> {
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const report = await this.findReportInTx(tx, reportId, organizationId);
        if (!report) {
          throw new NotFoundException(`Report ${reportId} not found.`);
        }
        const updated = await tx.report.update({
          where: { id: report.id },
          data: {
            cvssScore: body.cvssScore !== undefined ? Number(body.cvssScore) : undefined,
            cvssVector: body.cvssVector || undefined,
          },
          select: {
            id: true,
            cvssScore: true,
            cvssVector: true,
          } satisfies Prisma.ReportSelect,
        });
        return {
          success: true,
          report: {
            id: updated.id,
            cvssScore: Number(updated.cvssScore),
            cvssVector: updated.cvssVector,
          },
        };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to patch CVSS in DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to update CVSS score.');
    }
  }

  async getRemediation(reportId: string, organizationId: string): Promise<any> {
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const report = await this.findReportInTx(tx, reportId, organizationId);
        if (!report) return null;
        const record = await tx.remediationRecord.findFirst({
          where: { reportId: report.id },
          orderBy: { attemptNo: 'desc' },
          include: { retests: true },
        });
        if (!record) return null;
        return {
          attemptNo: record.attemptNo,
          status: record.status,
          evidenceType: record.evidenceType,
          commitSha: record.commitSha,
          targetBranch: record.targetBranch,
          deploymentEnv: record.deploymentEnv,
          deployedVersion: record.deployedVersion,
          deployedAt: record.deployedAt?.toISOString() || null,
          configHash: record.configHash ?? null,
          configArtifactCiphertext: record.configArtifactCiphertext ?? null,
          remediationNotesCiphertext: record.remediationNotesCiphertext ?? null,
          retests: record.retests || [],
        };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to load remediation: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to load remediation record.');
    }
  }

  async postRemediation(
    reportId: string,
    body: any,
    organizationId: string,
  ): Promise<{ success: boolean; remediation: any }> {
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const report = await this.findReportInTx(tx, reportId, organizationId);
        if (!report) {
          throw new NotFoundException(`Report ${reportId} not found.`);
        }
        const attemptNo = body.attemptNo || report.remediationAttemptNo + 1;
        const { evidenceType, configHash, configArtifactCiphertext } = validateRemediationEvidence(body);
        const record = await tx.remediationRecord.upsert({
          where: { reportId_attemptNo: { reportId: report.id, attemptNo } },
          create: {
            reportId: report.id,
            attemptNo,
            status: body.status || 'PROPOSED',
            evidenceType,
            commitSha: evidenceType === 'CODE_COMMIT' ? (body.commitSha || null) : null,
            targetBranch: evidenceType === 'CODE_COMMIT' ? (body.targetBranch || 'main') : null,
            configHash,
            configArtifactCiphertext,
            remediationNotesCiphertext: body.remediationNotesCiphertext || null,
            deploymentEnv: body.deploymentEnv || 'Production',
            deployedVersion: body.deployedVersion || 'v0.8.4',
            deployedAt: body.status === 'DEPLOYED' ? new Date() : null,
          },
          update: {
            status: body.status || 'PROPOSED',
            evidenceType,
            commitSha: evidenceType === 'CODE_COMMIT' ? (body.commitSha || undefined) : null,
            targetBranch: evidenceType === 'CODE_COMMIT' ? (body.targetBranch || undefined) : null,
            configHash: evidenceType === 'CONFIG_INFRASTRUCTURE' ? configHash : undefined,
            configArtifactCiphertext: evidenceType === 'CONFIG_INFRASTRUCTURE' ? configArtifactCiphertext : undefined,
            remediationNotesCiphertext: body.remediationNotesCiphertext || undefined,
            deploymentEnv: body.deploymentEnv || undefined,
            deployedVersion: body.deployedVersion || undefined,
            deployedAt: body.status === 'DEPLOYED' ? new Date() : undefined,
          },
        });

        await tx.report.update({
          where: { id: report.id },
          data: {
            remediationAttemptNo: attemptNo,
          },
        });

        return { success: true, remediation: record };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to save remediation in DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to persist remediation.');
    }
  }

  async recordRetest(
    reportId: string,
    body: any,
    organizationId: string,
  ): Promise<{ success: boolean; retest: any }> {
    try {
      return await this.runWithTenant(organizationId, async (tx) => {
        const report = await this.findReportInTx(tx, reportId, organizationId);
        if (!report) {
          throw new NotFoundException(`Report ${reportId} not found.`);
        }
        let remediation = await tx.remediationRecord.findFirst({
          where: { reportId: report.id },
          orderBy: { attemptNo: 'desc' },
        });

        if (!remediation) {
          remediation = await tx.remediationRecord.create({
            data: {
              reportId: report.id,
              attemptNo: report.remediationAttemptNo || 1,
              status: 'DEPLOYED',
              evidenceType: 'CODE_COMMIT',
              commitSha: 'c4f92d8e01b7a2d3f4e5a6b7c8d9e0f1a2b3c4d5',
              deploymentEnv: body.environment || 'Production',
              deployedVersion: 'v0.8.4',
            },
          });
        }

        const isPass = body.fixConfirmed === true || body.outcome === 'PASS';
        const evidence = await tx.retestEvidence.create({
          data: {
            reportId: report.id,
            remediationRecordId: remediation.id,
            attemptNo: remediation.attemptNo,
            verifierActorType: 'DEFENDER',
            fixConfirmed: isPass,
            verificationNotesCiphertext: body.notes || body.verificationNotes || 'Internal attestation recorded.',
          },
        });

        if (tx.remediationRecord.update) {
          await tx.remediationRecord.update({
            where: { id: remediation.id },
            data: { status: isPass ? 'VERIFIED' : 'FAILED' },
          });
        }

        await tx.report.update({
          where: { id: report.id },
          data: {
            state: isPass ? ReportState.VERIFIED_INTERNAL : ReportState.ACCEPTED,
          },
        });

        return { success: true, retest: evidence };
      });
    } catch (err: unknown) {
      if (err instanceof HttpException) throw err;
      this.logger.warn(`Failed to record retest in DB: ${err instanceof Error ? err.message : String(err)}`);
      throw new InternalServerErrorException('Failed to persist retest evidence.');
    }
  }

  async getOrgGithub(orgId: string, userId: string): Promise<any> {
    if (!orgId || !UUID_RE.test(orgId)) return null;
    await this.assertOrganizationRole(userId, orgId, ['ORG_OWNER', 'ORG_ADMIN']);
    return loadOrgGithubConfig(this.prisma, this.logger, orgId);
  }

  async saveOrgGithub(orgId: string, body: any, userId: string): Promise<{ success: boolean; config: any }> {
    if (!UUID_RE.test(orgId || '')) {
      throw new BadRequestException('A valid organization id is required.');
    }
    await this.assertOrganizationRole(userId, orgId, ['ORG_OWNER', 'ORG_ADMIN']);
    return persistOrgGithubConfig(this.prisma, this.logger, orgId, body);
  }

  /** Decrypts the organization's stored AES-256-GCM GitHub PAT strictly server-side inside RLS tenant context. */
  async resolveStoredGithubPat(orgId: string, userId: string): Promise<string | null> {
    await this.assertOrganizationRole(userId, orgId, ['ORG_OWNER', 'ORG_ADMIN', 'ORG_DEFENDER']);
    return decryptStoredGithubPat(this.prisma, orgId);
  }

  /** Verifies a GitHub commit server-side using the stored AES-256-GCM PAT (fails closed on resolver/RLS errors). */
  async verifyOrgGithubCommit(orgId: string, userId: string, body: VerifyGithubCommitInput) {
    if (!body.githubToken?.trim()) {
      await this.assertOrganizationRole(userId, orgId, ['ORG_OWNER', 'ORG_ADMIN', 'ORG_DEFENDER']);
    }
    return verifyGithubCommitWithStoredPat(this.prisma, orgId, body);
  }

  private async assertOrganizationRole(userId: string, organizationId: string, roles: string[]): Promise<void> {
    if (!organizationId || !UUID_RE.test(organizationId)) {
      throw new ForbiddenException('Active organization membership with the required role is required.');
    }
    const membership = await this.runWithTenant(organizationId, (tx) =>
      tx.userMembership.findFirst({
        where: { userId, organizationId, status: 'ACTIVE', role: { in: roles as any } },
        select: { userId: true } satisfies Prisma.UserMembershipSelect,
      }),
    );
    if (!membership) {
      throw new ForbiddenException('Active organization membership with the required role is required.');
    }
  }
}
