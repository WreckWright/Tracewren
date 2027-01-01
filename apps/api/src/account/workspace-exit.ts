import { ActorType, type Prisma } from '@prisma/client';
import type { AuditService } from '../audit/audit.service.js';
import type { PrismaService } from '../database/prisma.service.js';
import type { KeyLifecycleService } from '../keys/key-lifecycle.service.js';
import { CLOSED_REPORT_STATES } from '../reports/report-fsm.js';

/**
 * What stands between the only owner of a workspace and leaving it:
 * HAND_OVER: other people still work there, so one of them has to become the owner first.
 * DECIDE_REPORTS: nobody else is there, and researchers still wait for an answer.
 * CLOSES: nobody else is there and nothing is open, so the workspace closes with the account.
 */
export type OwnerExit = 'HAND_OVER' | 'DECIDE_REPORTS' | 'CLOSES';

/** Null when this person is not the only owner, and can simply leave. Runs in the workspace's tenant context. */
export async function ownerExit(tx: Prisma.TransactionClient, organizationId: string, userId: string): Promise<{ next: OwnerExit; openReports: number } | null> {
  const active = await tx.userMembership.findMany({ where: { organizationId, status: 'ACTIVE' }, select: { userId: true, role: true } });
  if (!active.some((m) => m.userId === userId && m.role === 'ORG_OWNER')) return null;
  const others = active.filter((m) => m.userId !== userId);
  if (others.some((m) => m.role === 'ORG_OWNER')) return null;
  // Removing a teammate ends their seats but leaves the membership row, so a seat says who still works here.
  const working = await tx.programDefender.count({ where: { organizationId, isActive: true, userId: { in: others.map((m) => m.userId) } } });
  const openReports = await tx.report.count({ where: { organizationId, state: { notIn: [...CLOSED_REPORT_STATES] } } });
  return { next: working > 0 ? 'HAND_OVER' : openReports > 0 ? 'DECIDE_REPORTS' : 'CLOSES', openReports };
}

/**
 * Closes a workspace whose last person leaves. The caller holds the organization row. Programs leave the public
 * directory and take no more reports, the domain is free for somebody else, and stored access to GitHub and Slack is
 * removed. Reports and the audit log stay: researchers keep their own reports, and the log cannot be changed.
 */
export async function closeWorkspace(
  tx: Prisma.TransactionClient,
  { keyLifecycle, audit }: { keyLifecycle: KeyLifecycleService; audit: AuditService },
  { organizationId, userId }: { organizationId: string; userId: string },
): Promise<void> {
  const seats = await tx.programDefender.findMany({ where: { organizationId, isActive: true }, orderBy: { programId: 'asc' }, select: { id: true, userId: true, programId: true } });
  for (const seat of seats) {
    await keyLifecycle.removeDefender(tx as unknown as PrismaService, { organizationId, programId: seat.programId, defender: seat, actorUserId: userId, closing: true });
  }
  await tx.program.updateMany({
    where: { organizationId },
    data: {
      visibility: 'INVITE_ONLY',
      submissionsPausedAt: new Date(),
      contactEmail: null,
      // A signed security.txt would keep sending researchers to a program that nobody reads.
      securityTxtCleartext: null,
      securityTxtSha256: null,
      securityTxtSignerUserId: null,
      securityTxtSignerFingerprint: null,
      securityTxtSignerPublicKey: null,
      securityTxtSignedAt: null,
      securityTxtExpiresAt: null,
    },
  });
  await tx.programInvitation.deleteMany({ where: { organizationId, acceptedAt: null } });
  await tx.organizationGithubConfig.deleteMany({ where: { organizationId } });
  await tx.organization.update({ where: { id: organizationId }, data: { domain: null, domainVerified: false, slackWebhookCipher: null } });
  await tx.userMembership.updateMany({ where: { organizationId }, data: { status: 'INACTIVE' } });
  await audit.appendEvent(
    { organizationId, organizationSlug: organizationId, actorType: ActorType.DEFENDER, actorUserId: userId, action: 'WORKSPACE_CLOSED', targetEntityType: 'ORGANIZATION', targetEntityId: organizationId },
    tx,
  );
}
