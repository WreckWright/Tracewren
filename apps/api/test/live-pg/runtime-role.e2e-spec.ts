/**
 * Runtime-role integration suite (run by test/live-pg/run-live-pg.sh, never on its own).
 * The Nest auth stack connects as `bbt_live_app`, a LOGIN member of bbt_app_runtime
 * (NOSUPERUSER, NOBYPASSRLS), so FORCE RLS is in effect exactly as in production.
 * Fixtures are written through a separate superuser client.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../../src/app.module.js';
import { PgThrottlerStorage } from '../../src/database/pg-throttler.storage.js';

const APP_URL = process.env.LIVE_PG_APP_URL || '';
const SUPER_URL = process.env.LIVE_PG_SUPER_URL || '';

function assertLocal(url: string, name: string): void {
  if (!url) throw new Error(`${name} must be set (run via test/live-pg/run-live-pg.sh).`);
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost'].includes(host)) {
    throw new Error(`Refusing to run against non-local host ${host}`);
  }
}

const ORG_A = '00000000-0000-4000-8000-0000000000c1';
const ORG_B = '00000000-0000-4000-8000-0000000000c2';
const USER_A = '00000000-0000-4000-8000-0000000000c9';
const PASSWORD = 'RuntimeRolePassword123!';

describe('Live runtime role (bbt_app_runtime, FORCE RLS): login, session guard and /me', () => {
  let app: NestExpressApplication;
  let superDb: PrismaClient;

  beforeAll(async () => {
    assertLocal(APP_URL, 'LIVE_PG_APP_URL');
    assertLocal(SUPER_URL, 'LIVE_PG_SUPER_URL');
    process.env.DATABASE_URL = APP_URL;
    process.env.DIRECT_DATABASE_URL = APP_URL;
    process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 5).toString('base64');

    superDb = new PrismaClient({ datasources: { db: { url: SUPER_URL } } });
    await superDb.organization.createMany({
      data: [
        { id: ORG_A, name: 'Runtime A', slug: 'runtime-a', onboardingCompletedAt: new Date() },
        { id: ORG_B, name: 'Runtime B', slug: 'runtime-b', onboardingCompletedAt: new Date() },
      ],
    });
    await superDb.user.create({
      data: {
        id: USER_A,
        email: 'runtime-a@tenant.test',
        passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
      },
    });
    await superDb.userMembership.create({
      data: { userId: USER_A, organizationId: ORG_A, role: 'ORG_OWNER', status: 'ACTIVE' },
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.set('trust proxy', 1);
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await superDb?.$disconnect();
  });

  it('connects as a role that cannot bypass RLS', async () => {
    const runtimeDb = new PrismaClient({ datasources: { db: { url: APP_URL } } });
    try {
      const rows = await runtimeDb.$queryRaw<Array<{ super: boolean; bypass: boolean }>>`
        SELECT rolsuper AS super, rolbypassrls AS bypass FROM pg_roles WHERE rolname = current_user`;
      expect(rows[0]).toEqual({ super: false, bypass: false });
      // Without any context the runtime role sees no memberships at all.
      expect(await runtimeDb.userMembership.count()).toBe(0);
    } finally {
      await runtimeDb.$disconnect();
    }
  });

  it('logs in, then the session guard and /me resolve only the user’s own tenant', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.201')
      .send({ email: 'runtime-a@tenant.test', password: PASSWORD });
    expect(login.status).toBe(200);
    expect(login.body.memberships.map((m: any) => m.organizationSlug)).toEqual(['runtime-a']);

    const me = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.memberships.map((m: any) => m.organizationSlug)).toEqual(['runtime-a']);
    expect(JSON.stringify(me.body)).not.toContain('runtime-b');
  });

  it('rejects a forged session token', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${'f'.repeat(64)}`);
    expect(res.status).toBe(401);
  });

  it('BYP-018: executes workspace program, report, discussion, remediation, and retest endpoints under bbt_app_runtime with FORCE RLS', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.202')
      .send({ email: 'runtime-a@tenant.test', password: PASSWORD });
    expect(login.status).toBe(200);
    const token = login.body.token as string;

    // Create & read program in ORG_A
    const createdProg = await request(app.getHttpServer())
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A)
      .send({ name: 'Core Runtime Program', slug: 'runtime-core', visibility: 'PUBLIC' });
    expect(createdProg.status).toBe(201);
    expect(createdProg.body.success).toBe(true);

    const programs = await request(app.getHttpServer())
      .get('/api/v1/programs')
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A);
    expect(programs.status).toBe(200);
    expect(programs.body.some((p: any) => p.slug === 'runtime-core')).toBe(true);

    // Create & read report in ORG_A
    const createdRep = await request(app.getHttpServer())
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A)
      .send({
        programSlug: 'runtime-core',
        title: 'Runtime RLS report',
        summary: 'Encrypted body payload',
        severity: 'High',
        cvss: 7.5,
      });
    expect(createdRep.status).toBe(201);
    const reportUuid = createdRep.body.report.uuid as string;

    const reports = await request(app.getHttpServer())
      .get('/api/v1/reports')
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A);
    expect(reports.status).toBe(200);
    expect(reports.body.some((r: any) => r.uuid === reportUuid)).toBe(true);

    // Discussion post & read under RLS
    const postedMsg = await request(app.getHttpServer())
      .post(`/api/v1/reports/${reportUuid}/discussions`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A)
      .send({ content: 'Triaging under FORCE RLS', lane: 'RESEARCHER_ORG' });
    expect(postedMsg.status).toBe(201);

    const msgs = await request(app.getHttpServer())
      .get(`/api/v1/reports/${reportUuid}/discussions`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A);
    expect(msgs.status).toBe(200);
    expect(msgs.body).toHaveLength(1);

    // Remediation & retest under RLS
    const rem = await request(app.getHttpServer())
      .post(`/api/v1/reports/${reportUuid}/remediation`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A)
      .send({ status: 'DEPLOYED', commitSha: 'a'.repeat(40), targetBranch: 'main' });
    expect(rem.status).toBe(201);

    const retest = await request(app.getHttpServer())
      .post(`/api/v1/reports/${reportUuid}/retest`)
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A)
      .send({ outcome: 'PASS', notes: 'Verified live under bbt_app_runtime' });
    expect(retest.status).toBe(201);

    // Defenders read & cross-tenant isolation against ORG_B
    const defenders = await request(app.getHttpServer())
      .get('/api/v1/defenders')
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_A);
    expect(defenders.status).toBe(200);

    const crossTenant = await request(app.getHttpServer())
      .get('/api/v1/reports')
      .set('Authorization', `Bearer ${token}`)
      .set('x-organization-id', ORG_B);
    expect(crossTenant.status).toBe(403);
  });

  it('FR-8.3: shares rate-limit counters in PostgreSQL across independent PgThrottlerStorage instances under bbt_app_runtime', async () => {
    const runtimeA = new PrismaClient({ datasources: { db: { url: APP_URL } } });
    const runtimeB = new PrismaClient({ datasources: { db: { url: APP_URL } } });
    try {
      const storeA = new PgThrottlerStorage(runtimeA as any);
      const storeB = new PgThrottlerStorage(runtimeB as any);
      const key = `shared-bucket-${Date.now()}`;

      const h1 = await storeA.increment(key, 60_000, 2, 60_000, 'default');
      const h2 = await storeB.increment(key, 60_000, 2, 60_000, 'default');
      const h3 = await storeA.increment(key, 60_000, 2, 60_000, 'default');

      expect(h1.totalHits).toBe(1);
      expect(h1.isBlocked).toBe(false);
      expect(h2.totalHits).toBe(2);
      expect(h2.isBlocked).toBe(false);
      expect(h3.totalHits).toBe(3);
      expect(h3.isBlocked).toBe(true);
      expect(h3.timeToBlockExpire).toBeGreaterThanOrEqual(1);
    } finally {
      await runtimeA.$disconnect();
      await runtimeB.$disconnect();
    }
  });
});
