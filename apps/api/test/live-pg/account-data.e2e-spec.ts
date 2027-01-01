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
import { encryptTotpSecret } from '../../src/auth/totp-encryption.js';
import { bootLiveApp, sessionFor, v6Pair } from '../setup/live-app.js';

const PASSWORD = 'Account-data-passphrase-2027';

describe('Consent, export and account deletion (live)', () => {
  let app: NestExpressApplication, db: PrismaClient, base: string, passwordHash: string, armor: string;
  const legalDir = mkdtempSync(join(tmpdir(), 'bbt-legal-data-'));
  const call = (token: string, method: 'get' | 'post', path: string, body?: object) =>
    request(base)[method](`/api/auth/${path}`).set('Authorization', `Bearer ${token}`).send(body);
  const remove = async (id: string, closeWorkspaces?: string[]) => call(await sessionFor(db, id), 'post', 'account/delete', { password: PASSWORD, confirmation: 'DELETE', closeWorkspaces });
  const handOver = async (token: string, org: string, seat: string) =>
    request(base).post(`/api/v1/defenders/${seat}/make-owner`).set('Authorization', `Bearer ${token}`).set('x-organization-id', org);
  const roles = async (org: string) => Object.fromEntries((await db.userMembership.findMany({ where: { organizationId: org } })).map((m) => [m.userId, `${m.role} ${m.status}`]));

  async function person(name: string): Promise<string> {
    const id = randomUUID();
    await db.user.create({ data: { id, email: `${name}-${id}@data.test`, fullName: name, passwordHash } });
    return id;
  }
  /** A workspace with one program; everyone listed can read its reports. */
  async function workspace(people: Array<[string, 'ORG_OWNER' | 'ORG_ADMIN' | 'ORG_DEFENDER', boolean]>) {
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

  it('exports every report a researcher sent, page by page, with only what a researcher may see', async () => {
    const [owner, me, other] = [await person('owner'), await person('sender'), await person('other')];
    const { org, program, report } = await workspace([[owner, 'ORG_OWNER', true]]);
    const second = await workspace([[owner, 'ORG_OWNER', true]]);
    await db.report.update({ where: { id: report }, data: { hunterId: other } });
    await db.report.update({ where: { id: second.report }, data: { hunterId: me } });
    const mine = [second.report, ...Array.from({ length: 11 }, () => randomUUID())];
    await db.report.createMany({
      data: mine.slice(1).map((id) => ({ id, organizationId: org, programId: program, displayId: `E-${id}`, hunterId: me, operationalLabel: 'INJECTION_VULNERABILITY' as const, assetScope: 'data.test', titleCiphertext: `title-${id}`, encryptedPayload: 'c', payloadBodySha256: 'a'.repeat(64) })),
    });
    const message = (lane: 'RESEARCHER_ORG' | 'REVIEWER_INTERNAL', senderUserId: string, encryptedBody: string) => ({ reportId: mine[1], senderActorType: 'DEFENDER' as const, senderUserId, lane, encryptedBody, bodySha256: 'b'.repeat(64) });
    await db.discussionMessage.createMany({ data: [message('RESEARCHER_ORG', owner, 'for-the-researcher'), message('REVIEWER_INTERNAL', owner, 'team-secret')] });
    const file = (area: string) => ({ reportId: mine[1], area, r2ObjectKey: randomUUID(), originalFilenameCiphertext: `name-${area}`, fileBytes: 5n, ciphertextSha256: 'c'.repeat(64), encryptedFileKeyPacket: 'k' });
    await db.attachment.createMany({ data: [file('RESEARCHER'), file('TEAM_ONLY')] });

    const token = await sessionFor(db, me);
    const seen: Array<{ id: string }> = [];
    let text = '', after: string | null = null, pages = 0;
    do {
      const res: request.Response = await call(token, 'get', `account/export/reports${after ? `?after=${after}` : ''}`);
      expect(res.status, res.text).toBe(200);
      seen.push(...res.body.items);
      text += res.text;
      after = res.body.next;
      pages += 1;
    } while (after);
    expect(pages).toBe(3);
    expect(seen.map((r) => r.id).sort((a, b) => a.localeCompare(b))).toEqual([...mine].sort((a, b) => a.localeCompare(b)));
    expect(text).toContain('for-the-researcher');
    expect(text).toContain('name-RESEARCHER');
    expect(text).not.toMatch(/team-secret|name-TEAM_ONLY/);
    expect((await call(token, 'get', 'account/export/reports?after=nonsense')).status).toBe(400);
    expect((await call(await sessionFor(db, owner), 'get', 'account/export/reports')).body).toEqual({ items: [], next: null });
  });

  it('exports the messages a member wrote, not those of others, and only from their own workspaces', async () => {
    const [owner, me] = [await person('owner'), await person('writer')];
    const { org, report } = await workspace([[owner, 'ORG_OWNER', true], [me, 'ORG_DEFENDER', true]]);
    const foreign = await workspace([[owner, 'ORG_OWNER', true]]);
    const message = (senderUserId: string, encryptedBody: string) => ({ reportId: report, senderActorType: 'DEFENDER' as const, senderUserId, lane: 'REVIEWER_INTERNAL' as const, encryptedBody, bodySha256: 'b'.repeat(64) });
    await db.discussionMessage.createMany({ data: [...Array.from({ length: 12 }, (_, i) => message(me, `mine-${i}`)), message(owner, 'theirs')] });
    const token = await sessionFor(db, me);
    const one = (await call(token, 'get', `account/export/messages?organizationId=${org}`)).body;
    const two = (await call(token, 'get', `account/export/messages?organizationId=${org}&after=${one.next}`)).body;
    const bodies = [...one.items, ...two.items].map((m: { encryptedBody: string }) => m.encryptedBody);
    expect([new Set(bodies).size, bodies.length, two.next]).toEqual([12, 12, null]);
    expect(bodies).not.toContain('theirs');
    expect((await call(token, 'get', `account/export/messages?organizationId=${foreign.org}`)).status).toBe(403);
    expect((await call(token, 'get', 'account/export/messages')).status).toBe(400);
  });

  it('the owner hands the workspace over, then leaves it', async () => {
    const [owner, next] = [await person('owner'), await person('next')];
    const { org } = await workspace([[owner, 'ORG_OWNER', true], [next, 'ORG_DEFENDER', true]]);
    const seatOf = async (userId: string) => (await db.programDefender.findFirstOrThrow({ where: { organizationId: org, userId } })).id;
    const token = await sessionFor(db, owner), seat = await seatOf(next);
    expect((await call(token, 'get', 'account/owned-workspaces')).body).toEqual([{ organizationId: org, name: 'Data', next: 'HAND_OVER', openReports: 1 }]);
    // Naming it does not close a workspace where other people work.
    expect((await remove(owner, [org])).status).toBe(409);

    expect((await handOver(await sessionFor(db, owner, false), org, seat)).status).toBe(403); // no fresh authenticator code
    expect((await handOver(await sessionFor(db, next), org, seat)).status).toBe(403);
    expect((await handOver(token, org, seat)).body.message).toMatch(/two-step sign-in/);
    await db.user.update({ where: { id: next }, data: { mfaEnabled: true, totpSecretCipher: encryptTotpSecret('JBSWY3DPEHPK3PXP') } });
    expect((await handOver(token, org, await seatOf(owner))).status).toBe(409);
    expect(await roles(org)).toEqual({ [owner]: 'ORG_OWNER ACTIVE', [next]: 'ORG_DEFENDER ACTIVE' });

    const res = await handOver(token, org, seat);
    expect(res.status, res.text).toBe(200);
    expect(await roles(org)).toEqual({ [owner]: 'ORG_ADMIN ACTIVE', [next]: 'ORG_OWNER ACTIVE' });
    expect(await db.auditEvent.findFirstOrThrow({ where: { organizationId: org, action: 'OWNERSHIP_TRANSFERRED' } })).toMatchObject({ actorUserId: owner });
    expect((await handOver(token, org, await seatOf(owner))).status).toBe(403);
    expect((await remove(owner)).status).toBe(200);
    expect(await roles(org)).toEqual({ [owner]: 'ORG_ADMIN INACTIVE', [next]: 'ORG_OWNER ACTIVE' });
  });

  it('two handovers at once leave one owner; a handover never goes to somebody who is leaving', async () => {
    const [owner, b, c] = [await person('owner'), await person('b'), await person('c')];
    const { org } = await workspace([[owner, 'ORG_OWNER', true], [b, 'ORG_DEFENDER', true], [c, 'ORG_DEFENDER', true]]);
    await db.user.updateMany({ where: { id: { in: [b, c] } }, data: { mfaEnabled: true } });
    const seat = async (userId: string) => (await db.programDefender.findFirstOrThrow({ where: { organizationId: org, userId } })).id;
    const token = await sessionFor(db, owner), [sb, sc] = [await seat(b), await seat(c)];
    expect((await Promise.all([handOver(token, org, sb), handOver(token, org, sc)])).map((r) => r.status).sort((x, y) => x - y)).toEqual([200, 403]);
    const owners = () => db.userMembership.findMany({ where: { organizationId: org, role: 'ORG_OWNER', status: 'ACTIVE' } });
    const [now] = await owners();
    expect(await owners()).toHaveLength(1);

    await db.user.updateMany({ where: { id: { in: [b, c] } }, data: { mfaEnabled: false } }); // so that account deletion asks for the password only
    const leaver = now.userId === b ? c : b;
    await db.user.update({ where: { id: leaver }, data: { mfaEnabled: false } });
    const nowToken = await sessionFor(db, now.userId), leaverSeat = now.userId === b ? sc : sb;
    await Promise.all([remove(leaver), db.user.update({ where: { id: leaver }, data: { mfaEnabled: true } }).then(() => handOver(nowToken, org, leaverSeat))]);
    expect(await owners()).toHaveLength(1);
  });

  it('the last person closes the workspace with their account, but only on purpose and with nothing open', async () => {
    const [owner, left] = [await person('owner'), await person('left')];
    const { org, program, report } = await workspace([[owner, 'ORG_OWNER', true], [left, 'ORG_ADMIN', false]]);
    await db.organization.update({ where: { id: org }, data: { domain: `${org}.test`, domainVerified: true, slackWebhookCipher: 'hook' } });
    await db.organizationGithubConfig.create({ data: { organizationId: org, tokenCipher: 'pat' } });
    await db.programInvitation.create({ data: { organizationId: org, programId: program, tokenHash: randomUUID(), inviteeEmail: 'late@data.test', expiresAt: new Date(Date.now() + 3_600_000) } });
    const owned = async () => (await call(await sessionFor(db, owner), 'get', 'account/owned-workspaces')).body[0].next;
    const stored = async () => ({ org: await db.organization.findUniqueOrThrow({ where: { id: org } }), program: await db.program.findUniqueOrThrow({ where: { id: program } }), roles: await roles(org) });
    const before = await stored();

    expect(await owned()).toBe('DECIDE_REPORTS');
    expect((await remove(owner, [org])).status).toBe(409);
    await db.report.update({ where: { id: report }, data: { state: 'REJECTED_INVALID' } });
    expect(await owned()).toBe('CLOSES');
    expect((await remove(owner)).status).toBe(409);
    expect((await remove(owner, [randomUUID()])).status).toBe(409);
    expect(await stored()).toEqual(before);

    const res = await remove(owner, [org]);
    expect(res.status, res.text).toBe(200);
    const after = await stored();
    expect(after.org).toMatchObject({ domain: null, domainVerified: false, slackWebhookCipher: null });
    expect(after.program).toMatchObject({ visibility: 'INVITE_ONLY' });
    expect(after.program.submissionsPausedAt).not.toBeNull();
    expect(after.roles).toEqual({ [owner]: 'ORG_OWNER INACTIVE', [left]: 'ORG_ADMIN INACTIVE' });
    expect(await db.organizationGithubConfig.count({ where: { organizationId: org } })).toBe(0);
    expect(await db.programInvitation.count({ where: { organizationId: org } })).toBe(0);
    expect(await db.report.count({ where: { id: report } })).toBe(1);
    expect((await request(base).get(`/api/v1/public/programs/${after.program.slug}`)).status).toBe(404);
    const log = await db.auditEvent.findMany({ where: { organizationId: org }, orderBy: { tenantSeqNo: 'asc' } });
    expect(log.map((e) => e.action)).toEqual(['DEFENDER_OFFBOARDED', 'WORKSPACE_CLOSED', 'MEMBER_ACCOUNT_DELETED']);
  });

  it('two owners who delete at the same moment leave one owner', async () => {
    const owners = [await person('a'), await person('b')];
    const { org } = await workspace([[owners[0], 'ORG_OWNER', false], [owners[1], 'ORG_OWNER', false]]);
    const done = await Promise.all(owners.map((id) => remove(id)));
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
