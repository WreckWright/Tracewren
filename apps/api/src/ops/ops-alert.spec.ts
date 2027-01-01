import { HttpException } from '@nestjs/common';
import { getCache } from '@vercel/functions';
import nodemailer from 'nodemailer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signCronRequest } from '../cron/cron-auth.js';
import { alertTarget, describeFailure, OpsLogger } from './ops-alert.js';
import { OpsController } from './ops.controller.js';

vi.mock('@vercel/functions', () => ({ getCache: vi.fn(), waitUntil: vi.fn() }));

const settle = () => new Promise((r) => setTimeout(r, 20));

describe('operations alerts', () => {
  const sendMail = vi.fn();
  beforeEach(() => {
    sendMail.mockReset().mockResolvedValue({});
    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail } as never);
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    for (const k of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'GMAIL_USER', 'GMAIL_APP_PASSWORD', 'OPS_ALERT_SLACK_WEBHOOK']) vi.stubEnv(k, '');
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('EMAIL_HOST', 'smtp.example.test');
    vi.stubEnv('EMAIL_USER', 'service@example.test');
    vi.stubEnv('EMAIL_PASS', 'x');
    vi.stubEnv('OPS_ALERT_EMAIL', 'owner@example.test');
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

  it('tells a person about an error once, without quoting what it contained', async () => {
    const logger = new OpsLogger();
    for (let i = 0; i < 5; i++) logger.error('Prisma database exception [P2010]: value "secret finding" from anna@example.test', 'PrismaExceptionFilter');
    await settle();
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe('owner@example.test');
    expect(mail.subject).toBe('[Wreckwren] Prisma database exception [P2010]');
    expect(JSON.stringify(mail)).not.toMatch(/secret finding|anna/);
    logger.error('Another failure', 'Other');
    await settle();
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('describes an unhandled exception by type, code and place, not by message', () => {
    const { what, where } = describeFailure(Object.assign(new TypeError('cannot read "secret"'), { code: 'E_BAD' }));
    expect(what).toBe('TypeError [E_BAD]');
    expect(where.join()).toContain('ops-alert.spec');
    expect(where.join()).not.toContain('secret');
  });

  it('shares the limit between running copies on Vercel, and still sends when the cache fails', async () => {
    vi.stubEnv('VERCEL', '1');
    const store = new Map<string, unknown>();
    const cache = { get: vi.fn(async (k: string) => store.get(k)), set: vi.fn(async (k: string, v: unknown) => { store.set(k, v); }) };
    vi.mocked(getCache).mockReturnValue(cache as never);
    for (let copy = 0; copy < 3; copy++) { new OpsLogger().error('Failed', 'X'); await settle(); }
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(cache.set).toHaveBeenCalledWith('X|Failed', true, { ttl: 900 });
    cache.get.mockRejectedValue(new Error('down'));
    new OpsLogger().error('Failed', 'X');
    await settle();
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('can wait for its messages before the process ends', async () => {
    let delivered = false;
    sendMail.mockImplementation(async () => { await settle(); delivered = true; });
    const logger = new OpsLogger();
    logger.error('API failed to start.', 'Bootstrap');
    await logger.flush();
    expect(delivered).toBe(true);
  });

  it('does not alert about warnings, and a failing channel does not break or repeat', async () => {
    const quiet = vi.spyOn(console, 'error').mockReturnValue();
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const logger = new OpsLogger();
    logger.warn('Just a warning', 'X');
    sendMail.mockRejectedValue(new Error('smtp down'));
    logger.error('Broken', 'X');
    await settle();
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(quiet).toHaveBeenCalledWith('Ops alert: 1 of 1 channels failed.');
  });

  it('falls back to the sending mailbox and is off without any channel', () => {
    vi.stubEnv('OPS_ALERT_EMAIL', '');
    expect(alertTarget()?.email?.to).toBe('service@example.test');
    vi.stubEnv('EMAIL_HOST', '');
    expect(alertTarget()).toBeNull();
  });

  it('accepts website errors only with the right signature', () => {
    const secret = 's'.repeat(40);
    vi.stubEnv('CRON_HMAC_SECRET', secret);
    const body = { route: '/programs/[slug]', type: 'render', digest: '123' };
    const rawBody = Buffer.from(JSON.stringify(body));
    const ts = String(Math.floor(Date.now() / 1000));
    const controller = new OpsController();
    const log = vi.spyOn((controller as unknown as { logger: { error: (m: string) => void } }).logger, 'error').mockReturnValue();
    expect(() => controller.webError({ rawBody } as never, ts, 'sha256=' + '0'.repeat(64), body)).toThrow(HttpException);
    expect(log).not.toHaveBeenCalled();
    controller.webError({ rawBody } as never, ts, signCronRequest(secret, ts, rawBody), body);
    expect(log).toHaveBeenCalledWith('Page or job failed at /programs/[slug] (render): reference 123');
  });
});
