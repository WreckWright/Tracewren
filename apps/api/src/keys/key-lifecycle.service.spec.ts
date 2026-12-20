import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import * as openpgp from 'openpgp';
import { KeyLifecycleService } from './key-lifecycle.service.js';

describe('KeyLifecycleService (FR-3.7 Defender Offboarding & Re-wrap, FR-3.8 Recovery Key Rotation)', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const progId = '22222222-2222-4222-8222-222222222222';
  const defId = '33333333-3333-4333-8333-333333333333';
  const offboardedUserId = '44444444-4444-4444-8444-444444444444';
  const activeUserId = '55555555-5555-4555-8555-555555555555';
  const reportId = '66666666-6666-4666-8666-666666666666';

  let prisma: any;
  let auditService: any;
  let service: KeyLifecycleService;

  beforeEach(() => {
    prisma = {
      programDefender: { findFirst: vi.fn(), update: vi.fn() },
      program: { findFirst: vi.fn(), update: vi.fn() },
      report: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
      reportRecipient: { deleteMany: vi.fn(), createMany: vi.fn() },
      discussionMessage: { updateMany: vi.fn() },
    };
    prisma.withTenantContext = vi.fn(async (_org: string, fn: (tx: any) => Promise<any>) => fn(prisma));
    auditService = { appendEvent: vi.fn().mockResolvedValue({}) };
    service = new KeyLifecycleService(prisma, auditService);
  });

  it('FR-3.7: offboards defender, increments recipientSetVersion, deletes REPORT_RECIPIENT rows, and appends audit event', async () => {
    prisma.programDefender.findFirst.mockResolvedValueOnce({
      id: defId,
      userId: offboardedUserId,
      programId: progId,
    });
    prisma.programDefender.update.mockResolvedValueOnce({ id: defId, isActive: false });
    prisma.program.update.mockResolvedValueOnce({ id: progId, recipientSetVersion: 2 });
    prisma.report.findMany.mockResolvedValueOnce([{ id: reportId }]);
    prisma.reportRecipient.deleteMany.mockResolvedValueOnce({ count: 2 });

    const res = await service.offboardProgramDefender(orgId, progId, defId, activeUserId, 'ORG_OWNER');
    expect(res.success).toBe(true);
    expect(res.recipientSetVersion).toBe(2);
    expect(res.removedRecipients).toBe(2);
    expect(res.affectedReportIds).toEqual([reportId]);
    expect(auditService.appendEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEFENDER_OFFBOARDED' }),
      expect.anything(),
    );

    await expect(
      service.offboardProgramDefender(orgId, progId, defId, activeUserId, 'ORG_DEFENDER'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('FR-3.8: rotates Master Recovery Public Key for ORG_OWNER with RFC 9580 v6 validation and rejects non-owners or mismatched fingerprint', async () => {
    const { publicKey } = await openpgp.generateKey({
      type: 'curve25519',
      userIDs: [{ name: 'Recovery', email: 'recovery@bbt.local' }],
      config: { v6Keys: true, aeadProtect: true },
    });
    const parsed = await openpgp.readKey({ armoredKey: publicKey });
    const fp = parsed.getFingerprint().toLowerCase();

    prisma.program.findFirst.mockResolvedValueOnce({ id: progId, recipientSetVersion: 2 });
    prisma.program.update.mockResolvedValueOnce({ id: progId, slug: 'core', recipientSetVersion: 3 });

    const res = await service.rotateProgramRecoveryKey(orgId, progId, activeUserId, 'ORG_OWNER', {
      newRecoveryPublicKeyArmor: publicKey,
      expectedFingerprint: fp,
    });
    expect(res.success).toBe(true);
    expect(res.recoveryKeyFingerprint).toBe(fp);
    expect(res.recipientSetVersion).toBe(3);

    await expect(
      service.rotateProgramRecoveryKey(orgId, progId, activeUserId, 'ORG_ADMIN', {
        newRecoveryPublicKeyArmor: publicKey,
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.rotateProgramRecoveryKey(orgId, progId, activeUserId, 'ORG_OWNER', {
        newRecoveryPublicKeyArmor: publicKey,
        expectedFingerprint: 'f'.repeat(64),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('FR-3.7: re-wraps report keys for active recipients, rejects stale recipientSetVersion (409), and blocks offboarded userId', async () => {
    const messageId = '77777777-7777-4777-8777-777777777777';
    prisma.report.findFirst.mockResolvedValue({
      id: reportId,
      programId: progId,
      stateVersion: 1,
      messages: [{ id: messageId }],
      attachments: [],
      cvssHistory: [],
      remediations: [],
    });
    prisma.program.findFirst.mockResolvedValue({
      id: progId,
      recipientSetVersion: 3,
      defenders: [{ userId: activeUserId }],
    });

    // Stale version -> 409
    await expect(
      service.rewrapReportKeys(orgId, reportId, activeUserId, 'ORG_OWNER', {
        targetRecipientSetVersion: 2,
        titleCiphertext: '-----BEGIN PGP MESSAGE-----\nT\n-----END PGP MESSAGE-----',
        encryptedPayload: '-----BEGIN PGP MESSAGE-----\nB\n-----END PGP MESSAGE-----',
        payloadBodySha256: 'a'.repeat(64),
        recipients: [{ userId: activeUserId, keyFingerprint: 'b'.repeat(64), recipientLane: 'CLASS_B', wrappedSessionKey: 'pkesk' }],
      }),
    ).rejects.toThrow(ConflictException);

    // Offboarded defender in recipients -> 400
    await expect(
      service.rewrapReportKeys(orgId, reportId, activeUserId, 'ORG_OWNER', {
        targetRecipientSetVersion: 3,
        titleCiphertext: '-----BEGIN PGP MESSAGE-----\nT\n-----END PGP MESSAGE-----',
        encryptedPayload: '-----BEGIN PGP MESSAGE-----\nB\n-----END PGP MESSAGE-----',
        payloadBodySha256: 'a'.repeat(64),
        recipients: [{ userId: offboardedUserId, keyFingerprint: 'b'.repeat(64), recipientLane: 'CLASS_B', wrappedSessionKey: 'pkesk' }],
        rewrappedMessages: [{ id: messageId, encryptedBody: '-----BEGIN PGP MESSAGE-----\nM\n-----END PGP MESSAGE-----', bodySha256: 'c'.repeat(64) }],
      }),
    ).rejects.toThrow(BadRequestException);

    // Missing a child from the authoritative inventory must abort before any writes.
    await expect(
      service.rewrapReportKeys(orgId, reportId, activeUserId, 'ORG_OWNER', {
        targetRecipientSetVersion: 3,
        titleCiphertext: '-----BEGIN PGP MESSAGE-----\nT\n-----END PGP MESSAGE-----',
        encryptedPayload: '-----BEGIN PGP MESSAGE-----\nB\n-----END PGP MESSAGE-----',
        payloadBodySha256: 'a'.repeat(64),
        recipients: [{ userId: activeUserId, keyFingerprint: 'b'.repeat(64), recipientLane: 'CLASS_B', wrappedSessionKey: 'pkesk' }],
      }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.report.update).not.toHaveBeenCalled();

    // Valid active recipient re-wrap -> succeeds
    prisma.report.update.mockResolvedValueOnce({ id: reportId, stateVersion: 2 });
    prisma.reportRecipient.deleteMany.mockResolvedValueOnce({ count: 1 });
    prisma.reportRecipient.createMany.mockResolvedValueOnce({ count: 1 });
    prisma.discussionMessage.updateMany.mockResolvedValueOnce({ count: 1 });

    const ok = await service.rewrapReportKeys(orgId, reportId, activeUserId, 'ORG_OWNER', {
      targetRecipientSetVersion: 3,
      titleCiphertext: '-----BEGIN PGP MESSAGE-----\nT\n-----END PGP MESSAGE-----',
      encryptedPayload: '-----BEGIN PGP MESSAGE-----\nB\n-----END PGP MESSAGE-----',
      payloadBodySha256: 'a'.repeat(64),
      recipients: [{ userId: activeUserId, keyFingerprint: 'b'.repeat(64), recipientLane: 'CLASS_B', wrappedSessionKey: 'pkesk' }],
      rewrappedMessages: [{ id: messageId, encryptedBody: '-----BEGIN PGP MESSAGE-----\nM\n-----END PGP MESSAGE-----', bodySha256: 'c'.repeat(64) }],
    });
    expect(ok.success).toBe(true);
    expect(ok.stateVersion).toBe(2);
    expect(ok.rewrappedMessageCount).toBe(1);
    expect(auditService.appendEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_KEY_REWRAPPED' }),
      expect.anything(),
    );
  });
});
