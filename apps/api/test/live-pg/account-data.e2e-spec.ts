/**
 * Live consent, export and account deletion as the runtime role under FORCE RLS: the real audit log, foreign keys and
 * offboarding rules decide here. Run by test/live-pg/run-live-pg.sh.
 */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as argon2 from 'argon2';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bootLiveApp, sessionFor, v6Pair } from '../setup/live-app.js';

const PASSWORD = 'Account-data-passphrase-2027';

describe('Consent, export and account deletion (live)', () => {
  let app: NestExpressApplication, db: PrismaClient, base: string, passwordHash: string, armor: string;
  const legalDir = mkdtempSync(join(tmpdir(), 'bbt-legal-data-'));
  const call = (token: string, method: 'get' | 'post', path: string, body?: object) =>
    request(base)[method](`/api/auth/${path}`).set('Authorization', `Bearer ${token}`).send(body);
  const remove = async (id: string) => call(await sessionFor(db, id), 'post', 'account/delete', { password: PASSWORD, confirmation: 'DELETE' });

  async function person(name: string): Promise<string> {
    const id = randomUUID();
    await db.user.create({ data: { id, email: `${name}-${id}@data.test`, fullName: name, passwordHash } });
    return id;
  }
  /** A workspace with one program; everyone listed can read its reports. */
  async function workspace(people: Array<[string, 'ORG_OWNER' | 'ORG_DEFENDER', boolean]>) {
    const org = randomUUID(), program = randomUUID(), report = randomUUID();
    await db.organization.create({ data: { id: org, name: 'Data', slug: `data-${org}`, onboardingCompletedAt: new Date() } });
    await db.program.create({ data: { id: program, organizationId: org, name: 'D', slug: `data-${program}`, recoveryPublicKey: armor, policyMarkdown: 'p' } });
    for (const [userId, role, reads] of people) {
      await db.userMembership.create({ data: { userId, organizationId: org, role, status: 'ACTIVE' } });
      if (reads) await db.programDefender.create({ data: { organizationId: org, programId: program, userId } });
    }
    await db.report.create({
      data: { id: report, organizationId: org, programId: program, displayId: `D-${report}`, operationalLabel: 'INJECTION_VULNERABILITY', assetScope: 'data.test', titleCiphertext: 'c', encryptedPayload: 'c', payloadBodySha256: 'a'.repeat(64) },
    });
    return { org, program, report };
  }

  beforeAll(async () => {
    process.env.LEGAL_DIR = legalDir;
    ({ app, superDb: db, base } = await bootLiveApp());
    passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id });
    armor = (await v6Pair('Recovery')).armor;
  }, 60_000);

  afterAll(async () => {
    vi.restoreAllMocks();
    delete process.env.LEGAL_DIR;
    await app?.close();
    await db?.$disconnect();
  });

  it('asks again only for the document that changed, and stores each acceptance once', async () => {
    const id = await person('reader'), token = await sessionFor(db, id);
    const publish = (doc: string, version: string) => writeFileSync(join(legalDir, `${doc}.md`), `version: ${version}\nText ${version}`);
    publish('terms', '1');
    publish('privacy', '1');
    expect((await call(token, 'get', 'consent')).body).toEqual({ required: true, pending: { terms: '1', privacy: '1' } });
    expect((await call(token, 'post', 'consent', { acceptedTermsVersion: '1' })).status).toBe(400);
    expect((await call(token, 'post', 'consent', { acceptedTermsVersion: '1', acceptedPrivacyVersion: '1' })).status).toBe(200);
    publish('privacy', '2');
    expect((await call(token, 'get', 'consent')).body.pending).toEqual({ terms: null, privacy: '2' });
    const twice = await Promise.all([1, 2].map(() => call(token, 'post', 'consent', { acceptedPrivacyVersion: '2' })));
    expect(twice.map((r) => r.status)).toEqual([200, 200]);
    expect((await call(token, 'get', 'consent')).body.required).toBe(false);
    expect(await db.userConsent.count({ where: { userId: id } })).toBe(3);
  });

  it('exports the account without secrets', async () => {
    const id = await person('exporter');
    const { org } = await workspace([[id, 'ORG_DEFENDER', false]]);
    const res = await call(await sessionFor(db, id), 'get', 'account/export');
    expect(res.status).toBe(200);
    expect(res.body.memberships).toMatchObject([{ organizationId: org, role: 'ORG_DEFENDER' }]);
    expect(res.text).not.toContain('argon2');
  });

  it('a team member leaves like an offboarded one: new reader list, no access, name and address gone, log intact', async () => {
    const [owner, id] = [await person('owner'), await person('leaver')];
    const { org, program, report } = await workspace([[owner, 'ORG_OWNER', true], [id, 'ORG_DEFENDER', true]]);
    const { email } = await db.user.findUniqueOrThrow({ where: { id } });
    await db.programInvitation.create({ data: { organizationId: org, programId: program, tokenHash: randomUUID(), inviteeEmail: email, expiresAt: new Date() } });
    const before = (await db.program.findUniqueOrThrow({ where: { id: program } })).recipientSetVersion;
    const token = await sessionFor(db, id);
    expect((await call(token, 'post', 'account/delete', { password: 'wrong', confirmation: 'DELETE' })).status).toBe(401);
    const res = await call(token, 'post', 'account/delete', { password: PASSWORD, confirmation: 'DELETE' });
    expect([res.status, res.body.mode], JSON.stringify(res.body)).toEqual([200, 'anonymized']);

    expect((await call(token, 'get', 'me')).status).toBe(401);
    expect((await db.program.findUniqueOrThrow({ where: { id: program } })).recipientSetVersion).toBe(before + 1);
    expect(await db.programDefender.findFirstOrThrow({ where: { userId: id } })).toMatchObject({ isActive: false });
    expect(await db.reportRecipient.count({ where: { reportId: report, userId: id } })).toBe(0);
    expect(await db.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ email: `deleted-${id}@deleted.invalid`, fullName: null, passwordHash: null });
    expect(await db.programInvitation.count({ where: { inviteeEmail: email } })).toBe(0);
    const log = await db.auditEvent.findMany({ where: { organizationId: org }, orderBy: { tenantSeqNo: 'asc' } });
    expect(log.map((e) => [e.action, e.actorUserId])).toEqual([['DEFENDER_OFFBOARDED', id], ['MEMBER_ACCOUNT_DELETED', id]]);
  });

  it('refuses the last reader of a program and the only owner, and changes nothing', async () => {
    const [owner, reader] = [await person('owner'), await person('reader')];
    await workspace([[owner, 'ORG_OWNER', false], [reader, 'ORG_DEFENDER', true]]);
    for (const id of [owner, reader]) {
      const before = await db.user.findUniqueOrThrow({ where: { id } });
      expect((await remove(id)).status).toBe(409);
      expect(await db.user.findUniqueOrThrow({ where: { id } })).toEqual(before);
      expect(await db.session.count({ where: { userId: id } })).toBe(1);
      expect(await db.userMembership.findFirstOrThrow({ where: { userId: id } })).toMatchObject({ status: 'ACTIVE' });
    }
  });

  it('two owners who delete at the same moment leave one owner', async () => {
    const owners = [await person('a'), await person('b')];
    const { org } = await workspace([[owners[0], 'ORG_OWNER', false], [owners[1], 'ORG_OWNER', false]]);
    const done = await Promise.all(owners.map(remove));
    expect(done.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 409]);
    expect(await db.userMembership.count({ where: { organizationId: org, role: 'ORG_OWNER', status: 'ACTIVE' } })).toBe(1);
  });

  it('a researcher without history is removed; one in the audit log stays as an empty account with their report', async () => {
    const [fresh, known, owner] = [await person('fresh'), await person('known'), await person('owner')];
    expect((await remove(fresh)).body.mode).toBe('hard_deleted');
    expect(await db.user.count({ where: { id: fresh } })).toBe(0);

    const { org, report } = await workspace([[owner, 'ORG_OWNER', true]]);
    await db.report.update({ where: { id: report }, data: { hunterId: known } });
    const { AuditService } = await import('../../src/audit/audit.service.js');
    await app.get(AuditService, { strict: false }).appendEvent({ organizationId: org, organizationSlug: org, actorType: 'HUNTER', actorUserId: known, action: 'REPORT_SUBMITTED', targetEntityType: 'REPORT', targetEntityId: report, reportId: report });
    expect((await remove(known)).body.mode).toBe('anonymized');
    expect(await db.report.findUniqueOrThrow({ where: { id: report } })).toMatchObject({ hunterId: known });
    expect(await db.auditEvent.findFirstOrThrow({ where: { reportId: report } })).toMatchObject({ actorUserId: known });
  });
});
