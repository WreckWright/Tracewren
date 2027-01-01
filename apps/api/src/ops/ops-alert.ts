import { ConsoleLogger } from '@nestjs/common';
import { getCache, waitUntil } from '@vercel/functions';
import nodemailer from 'nodemailer';
import { postSlackMessage } from '../notifications/team-slack.js';

/** One message per problem in this time, so a broken service sends a few messages and not thousands. */
const QUIET_MS = 15 * 60_000;
const MAX_KEYS = 200;

/**
 * Names a failure without its details: a database or mail error can quote what a person typed. Kept are the fixed
 * words before the first colon, the type and code of an error, and where in our code it happened.
 */
export function describeFailure(message: unknown): { what: string; where: string[] } {
  if (message instanceof Error) {
    const code = (message as { code?: unknown }).code;
    const where = (message.stack ?? '').split('\n').filter((l) => /^\s+at .*:\d+:\d+\)?$/.test(l)).slice(0, 4).map((l) => l.trim().slice(0, 200));
    return { what: `${message.name}${typeof code === 'string' && /^[A-Z0-9_]{2,40}$/.test(code) ? ` [${code}]` : ''}`, where };
  }
  const fixed = (typeof message === 'string' ? message : 'Unnamed failure').split(/:\s|\n/)[0];
  return { what: fixed.replace(/\S+@\S+/g, '[address]').slice(0, 160), where: [] };
}

interface Target { email?: { to: string; host: string; port: number; user: string; pass: string }; slack?: string }

/** Alerts go to OPS_ALERT_EMAIL, or else to the mailbox that the service sends from, and to Slack when a webhook is set. */
export function alertTarget(env: NodeJS.ProcessEnv = process.env): Target | null {
  const host = env.EMAIL_HOST || env.SMTP_HOST;
  const user = env.EMAIL_USER || env.SMTP_USER || env.GMAIL_USER;
  const pass = env.EMAIL_PASS || env.SMTP_PASS || env.GMAIL_APP_PASSWORD;
  const to = env.OPS_ALERT_EMAIL?.trim() || (user?.includes('@') ? user : undefined);
  const slack = env.OPS_ALERT_SLACK_WEBHOOK?.trim() || undefined;
  const email = host && user && pass && to ? { to, host, user, pass, port: Number(env.EMAIL_PORT || env.SMTP_PORT) || 587 } : undefined;
  return email || slack ? { email, slack } : null;
}

async function send(target: Target, subject: string, text: string): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  if (target.email) {
    const { to, host, port, user, pass } = target.email;
    const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 });
    jobs.push(transport.sendMail({ from: user, to, subject, text }));
  }
  if (target.slack) jobs.push(postSlackMessage(target.slack, `${subject}\n${text}`));
  const failed = (await Promise.allSettled(jobs)).filter((r) => r.status === 'rejected');
  // Straight to the console: the logger would raise an alert about the alert.
  if (failed.length) console.error(`Ops alert: ${failed.length} of ${jobs.length} channels failed.`);
}

/** The normal logger, which also tells a person about every error. Only main.ts installs it, so tests never send. */
export class OpsLogger extends ConsoleLogger {
  private readonly lastSent = new Map<string, number>();
  private readonly pending = new Set<Promise<void>>();

  /** Waits for messages that are on their way. For use before the process ends. */
  async flush(): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([Promise.all(this.pending), new Promise((resolve) => { timer = setTimeout(resolve, 10_000); })]);
    clearTimeout(timer);
  }

  override error(message: unknown, ...rest: unknown[]): void {
    super.error(message as string, ...(rest as [string]));
    const last = rest.at(-1);
    const job: Promise<void> = this.alert(message, typeof last === 'string' && !last.includes('\n') ? last : 'API').catch(() => console.error('Ops alert failed.')).finally(() => this.pending.delete(job));
    this.pending.add(job);
    waitUntil(job); // Vercel may freeze the function as soon as the answer is out. Elsewhere this does nothing.
  }

  private async alert(message: unknown, context: string): Promise<void> {
    const target = alertTarget();
    if (!target) return;
    const { what, where } = describeFailure(message);
    const key = `${context}|${what}`;
    const now = Date.now();
    if (now - (this.lastSent.get(key) ?? -Infinity) < QUIET_MS) return;
    if (this.lastSent.size >= MAX_KEYS) this.lastSent.clear();
    this.lastSent.set(key, now);
    if (!(await this.firstAnywhere(key))) return;
    const lines = [`Where: ${context}`, `What: ${what}`, `When: ${new Date(now).toISOString()}`, ...where, '', 'Details are in the server log. The same problem is not reported again for 15 minutes.', 'What to do: architecture/OPERATIONS_RUNBOOK.md'];
    await send(target, `[Wreckwren] ${what}`, lines.join('\n'));
  }

  /** On Vercel many copies run at once. Their shared cache is asked, not the database: that may be what is broken. */
  private async firstAnywhere(key: string): Promise<boolean> {
    if (!process.env.VERCEL) return true;
    try {
      const cache = getCache({ namespace: 'ops-alert' });
      if (await cache.get(key)) return false;
      await cache.set(key, true, { ttl: QUIET_MS / 1000 });
    } catch {
      // Two messages are better than none.
    }
    return true;
  }
}
