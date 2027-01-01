import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ActorType, type Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuditService } from '../audit/audit.service.js';
import { decryptTotpSecret, encryptTotpSecret } from '../auth/totp-encryption.js';
import { matchTotpCounter } from '../auth/totp.util.js';
import { PrismaService } from '../database/prisma.service.js';
import { KeyLifecycleService } from '../keys/key-lifecycle.service.js';
import type { AcceptConsentDto, DeleteAccountDto, ReplaceAuthenticatorDto } from './dto/security.dto.js';
import { findPendingConsents, recordConsent, requireConsent, type PendingConsentStatus } from './legal.js';
import { consumeAuthBucket } from './rate-buckets.js';
import { consumeRecoveryCode, issueRecoveryCodes } from './recovery-codes.js';
import { closeWorkspace, ownerExit, type OwnerExit } from './workspace-exit.js';

/** A person's own sign-in security: devices, recovery codes and a lost authenticator (gaps G-04, G-13). */
@Injectable()
export class SecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly keyLifecycle: KeyLifecycleService,
    private readonly audit: AuditService,
  ) {}

  async listSessions(userId: string, currentSessionId: string) {
    const rows = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
    });
    return rows.map((s) => ({
      id: s.id,
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      current: s.id === currentSessionId,
    }));
  }

  async endSession(userId: string, sessionId: string): Promise<{ success: true }> {
    const ended = await this.prisma.session.deleteMany({ where: { id: sessionId, userId } });
    if (ended.count !== 1) throw new NotFoundException('That session has already ended.');
    return { success: true };
  }

  async endOtherSessions(userId: string, currentSessionId: string): Promise<{ success: true; ended: number }> {
    const ended = await this.prisma.session.deleteMany({ where: { userId, id: { not: currentSessionId } } });
    return { success: true, ended: ended.count };
  }

  async recoveryCodeStatus(userId: string) {
    const [total, remaining] = await Promise.all([
      this.prisma.userRecoveryCode.count({ where: { userId } }),
      this.prisma.userRecoveryCode.count({ where: { userId, usedAt: null } }),
    ]);
    return { total, remaining };
  }

  /** Needs a fresh authenticator check (the route requires it). Earlier codes stop working. */
  async createRecoveryCodes(userId: string): Promise<{ codes: string[] }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { mfaEnabled: true } });
    if (!user?.mfaEnabled) throw new BadRequestException('Set up an authenticator app first.');
    return { codes: await this.prisma.$transaction((tx) => issueRecoveryCodes(tx, userId)) };
  }

  /**
   * Swaps a lost authenticator for a new one in one step, so the account is never left without one: password,
   * one unused recovery code and a valid code from the new app. Every other session ends and new recovery
   * codes are issued.
   */
  async replaceAuthenticator(userId: string, currentSessionId: string, dto: ReplaceAuthenticatorDto): Promise<{ codes: string[] }> {
    await consumeAuthBucket(this.prisma, 'mfa-replace:user', userId, 5);
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true, mfaEnabled: true } });
    if (!user?.passwordHash || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('The password is not correct.');
    }
    if (!user.mfaEnabled) throw new BadRequestException('This account has no authenticator yet. Set one up instead.');
    const counter = matchTotpCounter(dto.totpSecret, dto.totpCode);
    if (counter === null) throw new BadRequestException('The code from the new authenticator app is not correct.');

    return this.prisma.$transaction(async (tx) => {
      if (!(await consumeRecoveryCode(tx, userId, dto.recoveryCode))) {
        throw new UnauthorizedException('That recovery code is not valid or was already used.');
      }
      await tx.user.update({ where: { id: userId }, data: { totpSecretCipher: encryptTotpSecret(dto.totpSecret), lastTotpCounter: counter } });
      await tx.session.deleteMany({ where: { userId, id: { not: currentSessionId } } });
      return { codes: await issueRecoveryCodes(tx, userId) };
    });
  }

  /** Checks whether the signed-in user needs to accept newly published legal terms or privacy policy. */
  getConsentStatus(userId: string): Promise<PendingConsentStatus> {
    return findPendingConsents(this.prisma, userId);
  }

  /** Records acceptance of the currently published legal documents for an existing signed-in user. */
  async acceptCurrentConsent(userId: string, dto: AcceptConsentDto): Promise<{ accepted: Array<{ document: string; version: string }> }> {
    // Only what is still open: a document accepted earlier is not asked for, or stored, a second time.
    const { pending } = await findPendingConsents(this.prisma, userId);
    const documents = requireConsent(dto, (['terms', 'privacy'] as const).filter((slug) => pending[slug]));
    await recordConsent(this.prisma, userId, documents);
    return { accepted: documents.map((d) => ({ document: d.document, version: d.version })) };
  }

  /** GDPR Art. 15 / 20: the signed-in user's own account data, without secrets and hashes. AccountExportService adds reports and messages. */
  async exportAccountData(userId: string) {
    await consumeAuthBucket(this.prisma, 'account-export:user', userId, 5);
    const [user, consents, keys, sessions, memberships] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, fullName: true, mfaEnabled: true, createdAt: true, updatedAt: true },
      }),
      this.prisma.userConsent.findMany({
        where: { userId },
        orderBy: { acceptedAt: 'desc' },
        select: { document: true, version: true, textSha256: true, acceptedAt: true },
      }),
      this.prisma.userKey.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { fingerprint: true, keyType: true, publicKeyArmor: true, isActive: true, createdAt: true, revokedAt: true },
      }),
      this.prisma.session.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      }),
      this.prisma.withUserContext(userId, (tx) =>
        tx.userMembership.findMany({
          where: { userId },
          select: { organizationId: true, role: true, status: true, createdAt: true },
        }),
      ),
    ]);
    if (!user) throw new NotFoundException('Account not found.');
    return {
      schema: 'wreckwren-account-export-v2',
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        mfaEnabled: user.mfaEnabled,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
      consents: consents.map((c) => ({ ...c, acceptedAt: c.acceptedAt.toISOString() })),
      keys: keys.map((k) => ({ ...k, createdAt: k.createdAt.toISOString(), revokedAt: k.revokedAt?.toISOString() ?? null })),
      sessions: sessions.map((s) => ({ ...s, createdAt: s.createdAt.toISOString(), expiresAt: s.expiresAt.toISOString() })),
      memberships: memberships.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    };
  }

  /** Workspaces this person owns alone, and what each one needs before they can leave. Shown before they confirm. */
  async ownedWorkspaces(userId: string): Promise<Array<{ organizationId: string; name: string; next: OwnerExit; openReports: number }>> {
    const owned = await this.prisma.withUserContext(userId, (tx) =>
      tx.userMembership.findMany({ where: { userId, role: 'ORG_OWNER', status: 'ACTIVE' }, orderBy: { organizationId: 'asc' }, select: { organizationId: true } }),
    );
    const found = [];
    for (const { organizationId } of owned) {
      const exit = await this.prisma.withTenantContext(organizationId, async (tx) => {
        const blocked = await ownerExit(tx, organizationId, userId);
        if (!blocked) return null;
        const org = await tx.organization.findUnique({ where: { id: organizationId }, select: { name: true } });
        return { organizationId, name: org?.name ?? 'Workspace', ...blocked };
      });
      if (exit) found.push(exit);
    }
    return found;
  }

  /**
   * GDPR Art. 17: a person deletes their own account. Everything happens in one transaction, so a refusal changes
   * nothing. Each program is left by the same rules as when an administrator removes somebody. The row itself goes
   * only when nothing points to it: the audit log cannot be changed, so its author stays as an empty account.
   */
  async deleteAccount(userId: string, dto: DeleteAccountDto): Promise<{ deleted: true; mode: 'hard_deleted' | 'anonymized' }> {
    await consumeAuthBucket(this.prisma, 'account-delete:user', userId, 5);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, passwordHash: true, mfaEnabled: true, totpSecretCipher: true },
    });
    if (!user?.passwordHash || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('The password is not correct.');
    }
    if (user.mfaEnabled) {
      if (!dto.totpCode || !user.totpSecretCipher) {
        throw new BadRequestException('Enter your 6-digit authenticator code to delete your account.');
      }
      let secret: string;
      try {
        secret = decryptTotpSecret(user.totpSecretCipher);
      } catch {
        throw new UnauthorizedException('Invalid authenticator configuration.');
      }
      const counter = matchTotpCounter(secret, dto.totpCode);
      if (counter === null) throw new UnauthorizedException('The authenticator code is not correct.');
      const consumed = await this.prisma.$executeRawUnsafe(
        `UPDATE bbt_core.users SET last_totp_counter = $1 WHERE id = $2::uuid AND (last_totp_counter IS NULL OR last_totp_counter < $1)`,
        counter,
        userId,
      );
      if (consumed !== 1) throw new UnauthorizedException('The authenticator code was already used. Wait for the next code.');
    }

    const email = `deleted-${userId}@deleted.invalid`;
    const wasMember = await this.prisma.withUserContext(userId, async (tx) => {
      // Ordered, so two deletions that share workspaces cannot wait for each other.
      const memberships = await tx.userMembership.findMany({ where: { userId }, orderBy: { organizationId: 'asc' }, select: { organizationId: true } });
      for (const m of memberships) await this.leaveWorkspace(tx, userId, { oldEmail: user.email, newEmail: email }, m.organizationId, dto.closeWorkspaces ?? []);

      await tx.session.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.userRecoveryCode.deleteMany({ where: { userId } });
      await tx.userKey.updateMany({ where: { userId }, data: { isActive: false, revokedAt: new Date(), encryptedPrivateKeyBackup: null } });
      // The hourly job removes inbox rows marked as deleted.
      await tx.userNotification.updateMany({ where: { userId, deletedAt: null }, data: { deletedAt: new Date() } });
      await tx.user.update({
        where: { id: userId },
        data: { email, fullName: null, avatarUrl: null, passwordHash: null, googleId: null, githubId: null, mfaEnabled: false, totpSecretCipher: null, lastTotpCounter: null },
      });
      return memberships.length > 0;
    });
    if (wasMember) return { deleted: true, mode: 'anonymized' };
    try {
      await this.prisma.user.delete({ where: { id: userId } });
      return { deleted: true, mode: 'hard_deleted' };
    } catch {
      return { deleted: true, mode: 'anonymized' }; // Something still points to the row, which is already empty.
    }
  }

  private async leaveWorkspace(
    tx: Prisma.TransactionClient,
    userId: string,
    { oldEmail, newEmail }: { oldEmail: string; newEmail: string },
    organizationId: string,
    mayClose: string[],
  ): Promise<void> {
    await tx.$executeRaw`SELECT pg_catalog.set_config('app.current_tenant_id', ${organizationId}, true)`;
    // Two owners who leave together, or a handover at the same moment, take turns here. The role is read after the lock.
    await tx.$queryRaw`SELECT id FROM bbt_core.organizations WHERE id = ${organizationId}::uuid FOR UPDATE`;
    const exit = await ownerExit(tx, organizationId, userId);
    if (exit?.next === 'HAND_OVER') {
      throw new ConflictException('Other people work in a workspace that only you own. Make one of them the owner first, on the Team page.');
    }
    if (exit?.next === 'DECIDE_REPORTS') {
      throw new ConflictException('A workspace that only you own still has open reports. Close them first, so no researcher is left without an answer.');
    }
    if (exit && !mayClose.includes(organizationId)) {
      throw new ConflictException('You are the only person in a workspace, and it closes with your account. Confirm that first.');
    }
    if (exit) await closeWorkspace(tx, { keyLifecycle: this.keyLifecycle, audit: this.audit }, { organizationId, userId });
    const seats = await tx.programDefender.findMany({ where: { organizationId, userId, isActive: true }, orderBy: { programId: 'asc' }, select: { id: true, userId: true, programId: true } });
    for (const seat of seats) {
      await this.keyLifecycle.removeDefender(tx as unknown as PrismaService, { organizationId, programId: seat.programId, defender: seat, actorUserId: userId });
    }
    await tx.userMembership.updateMany({ where: { organizationId, userId }, data: { status: 'INACTIVE' } });
    await tx.programInvitation.updateMany({ where: { organizationId, inviteeEmail: oldEmail }, data: { inviteeEmail: newEmail } });
    await tx.notificationOutbox.deleteMany({ where: { organizationId, recipientEmail: oldEmail } });
    await this.audit.appendEvent(
      { organizationId, organizationSlug: organizationId, actorType: ActorType.DEFENDER, actorUserId: userId, action: 'MEMBER_ACCOUNT_DELETED', targetEntityType: 'USER', targetEntityId: userId },
      tx,
    );
  }
}
