import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encryptTotpSecret } from '../auth/totp-encryption.js';
import { generateTotpCode } from '../auth/totp.util.js';
import { SecurityService } from './security.service.js';

function makePrisma() {
  const prisma: any = {
    $queryRawUnsafe: vi.fn().mockResolvedValue([{ attempt_count: 1, retry_after_seconds: 900 }]),
    $executeRawUnsafe: vi.fn().mockResolvedValue(1),
    $executeRaw: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockResolvedValue([]),
    programInvitation: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    notificationOutbox: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    userNotification: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    user: {
      findUnique: vi.fn(),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
    },
    userConsent: {
      findMany: vi.fn().mockResolvedValue([]),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    userKey: {
      findMany: vi.fn().mockResolvedValue([]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    session: {
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    passwordResetToken: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    userRecoveryCode: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    userMembership: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(0),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    report: { count: vi.fn().mockResolvedValue(0) },
    programDefender: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi.fn().mockResolvedValue([{ id: 'seat-1', userId: '11111111-1111-4111-8111-111111111111', programId: 'program-1' }]),
    },
  };
  prisma.$transaction = vi.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma));
  prisma.withUserContext = vi.fn(async (_uid: string, cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma));
  prisma.withTenantContext = vi.fn(async (_oid: string, cb: (tx: typeof prisma) => Promise<unknown>) => cb(prisma));
  return prisma;
}

const removeDefender = vi.fn().mockResolvedValue({});
const appendEvent = vi.fn().mockResolvedValue({});
const makeService = (prisma: any) => new SecurityService(prisma, { removeDefender } as any, { appendEvent } as any);

describe('SecurityService — Consent Gate, Data Export & Account Deletion', () => {
  const USER_ID = '11111111-1111-4111-8111-111111111111';
  const ORG_ID = '22222222-2222-4222-8222-222222222222';
  let legalDir: string;

  beforeEach(() => {
    legalDir = mkdtempSync(join(tmpdir(), 'pro01-legal-'));
    process.env.LEGAL_DIR = legalDir;
    process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
  });

  afterEach(() => {
    delete process.env.LEGAL_DIR;
    rmSync(legalDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('reports no pending consent when legal documents are unpublished', async () => {
    const prisma = makePrisma();
    const service = makeService(prisma);
    await expect(service.getConsentStatus(USER_ID)).resolves.toEqual({
      required: false,
      pending: { terms: null, privacy: null },
    });
  });

  it('detects newly published terms and records user acceptance', async () => {
    writeFileSync(join(legalDir, 'terms.md'), 'version: 2027-01\n\n# Terms\nUpdated terms body.', 'utf8');
    const prisma = makePrisma();
    const service = makeService(prisma);

    await expect(service.getConsentStatus(USER_ID)).resolves.toEqual({
      required: true,
      pending: { terms: '2027-01', privacy: null },
    });

    await expect(service.acceptCurrentConsent(USER_ID, { acceptedTermsVersion: '2026-01' })).rejects.toThrow(BadRequestException);

    const accepted = await service.acceptCurrentConsent(USER_ID, { acceptedTermsVersion: '2027-01' });
    expect(accepted).toEqual({ accepted: [{ document: 'TERMS', version: '2027-01' }] });
    expect(prisma.userConsent.createMany).toHaveBeenCalledTimes(1);
    const savedRow = prisma.userConsent.createMany.mock.calls[0][0].data[0];

    prisma.userConsent.findMany.mockResolvedValueOnce([savedRow]);
    await expect(service.getConsentStatus(USER_ID)).resolves.toEqual({
      required: false,
      pending: { terms: null, privacy: null },
    });
  });

  it('asks only for the document that changed, and accepts it on its own', async () => {
    writeFileSync(join(legalDir, 'terms.md'), 'version: 1\n\nTerms.', 'utf8');
    writeFileSync(join(legalDir, 'privacy.md'), 'version: 2\n\nPrivacy, changed.', 'utf8');
    const prisma = makePrisma();
    prisma.userConsent.findMany.mockResolvedValue([{ document: 'TERMS', version: '1' }, { document: 'PRIVACY', version: '1' }]);
    const service = makeService(prisma);
    expect((await service.getConsentStatus(USER_ID)).pending).toEqual({ terms: null, privacy: '2' });
    await expect(service.acceptCurrentConsent(USER_ID, { acceptedPrivacyVersion: '2' })).resolves.toEqual({ accepted: [{ document: 'PRIVACY', version: '2' }] });
  });

  it('exports account data without exposing passwordHash or TOTP secrets', async () => {
    const prisma = makePrisma();
    const now = new Date('2027-01-01T12:00:00.000Z');
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      email: 'alice@example.com',
      fullName: 'Alice',
      mfaEnabled: true,
      createdAt: now,
      updatedAt: now,
    });
    prisma.userConsent.findMany.mockResolvedValue([
      { document: 'TERMS', version: '2027-01', textSha256: 'abc', acceptedAt: now },
    ]);
    prisma.userMembership.findMany.mockResolvedValue([
      { organizationId: ORG_ID, role: 'ORG_DEFENDER', status: 'ACTIVE', createdAt: now },
    ]);

    const service = makeService(prisma);
    const exported = await service.exportAccountData(USER_ID);
    expect(exported.schema).toBe('wreckwren-account-export-v2');
    expect(exported.account.email).toBe('alice@example.com');
    expect('passwordHash' in exported.account).toBe(false);
    expect('totpSecretCipher' in exported.account).toBe(false);
    expect(exported.consents).toHaveLength(1);
    expect(exported.memberships).toHaveLength(1);
  });

  it('rejects account deletion with wrong password or missing MFA code', async () => {
    const prisma = makePrisma();
    const passwordHash = await argon2.hash('CorrectHorse123!', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      passwordHash,
      mfaEnabled: true,
      totpSecretCipher: encryptTotpSecret('JBSWY3DPEHPK3PXP'),
    });
    const service = makeService(prisma);

    await expect(service.deleteAccount(USER_ID, { password: 'wrong', confirmation: 'DELETE' })).rejects.toThrow(UnauthorizedException);
    await expect(service.deleteAccount(USER_ID, { password: 'CorrectHorse123!', confirmation: 'DELETE' })).rejects.toThrow(BadRequestException);
  });

  it('blocks deletion when the user is the sole active ORG_OWNER of a workspace', async () => {
    const prisma = makePrisma();
    const passwordHash = await argon2.hash('CorrectHorse123!', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      passwordHash,
      mfaEnabled: false,
      totpSecretCipher: null,
    });
    prisma.userMembership.findMany.mockResolvedValue([
      { organizationId: ORG_ID, userId: USER_ID, role: 'ORG_OWNER', status: 'ACTIVE' },
    ]);

    const service = makeService(prisma);
    await expect(service.deleteAccount(USER_ID, { password: 'CorrectHorse123!', confirmation: 'DELETE' })).rejects.toThrow(ConflictException);
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('hard-deletes a standalone researcher account with valid credentials', async () => {
    const prisma = makePrisma();
    const passwordHash = await argon2.hash('CorrectHorse123!', { type: argon2.argon2id });
    const secret = 'JBSWY3DPEHPK3PXP';
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      passwordHash,
      mfaEnabled: true,
      totpSecretCipher: encryptTotpSecret(secret),
    });
    prisma.userMembership.findMany.mockResolvedValue([]);

    const service = makeService(prisma);
    const res = await service.deleteAccount(USER_ID, {
      password: 'CorrectHorse123!',
      totpCode: generateTotpCode(secret),
      confirmation: 'DELETE',
    });
    expect(res).toEqual({ deleted: true, mode: 'hard_deleted' });
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: USER_ID } });
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: USER_ID } });
  });

  it('anonymizes a workspace member account while deactivating memberships and keys', async () => {
    const prisma = makePrisma();
    const passwordHash = await argon2.hash('CorrectHorse123!', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: USER_ID,
      passwordHash,
      mfaEnabled: false,
      totpSecretCipher: null,
    });
    prisma.userMembership.findMany.mockResolvedValue([
      { organizationId: ORG_ID, role: 'ORG_DEFENDER', status: 'ACTIVE' },
    ]);

    const service = makeService(prisma);
    const res = await service.deleteAccount(USER_ID, { password: 'CorrectHorse123!', confirmation: 'DELETE' });
    expect(res).toEqual({ deleted: true, mode: 'anonymized' });
    expect(removeDefender).toHaveBeenCalledWith(prisma, expect.objectContaining({ organizationId: ORG_ID, programId: 'program-1' }));
    expect(prisma.userMembership.updateMany).toHaveBeenCalledWith({
      where: { organizationId: ORG_ID, userId: USER_ID },
      data: { status: 'INACTIVE' },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: USER_ID },
      data: expect.objectContaining({
        email: `deleted-${USER_ID}@deleted.invalid`,
        fullName: null,
        passwordHash: null,
        mfaEnabled: false,
      }),
    });
  });
});
