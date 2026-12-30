import { Body, Controller, Headers, HttpCode, HttpStatus, Logger, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { loadCronSecret, verifyCronRequest } from '../cron/cron-auth.js';

const clean = (value: unknown, pattern: RegExp) => (typeof value === 'string' && pattern.test(value) ? value : 'unknown');

/** The website's server reports its own errors here (instrumentation.ts), signed like the hourly job, so they reach the same alerts. */
@SkipThrottle()
@Controller('internal')
export class OpsController {
  private readonly logger = new Logger('Website');

  @Post('web-error')
  @HttpCode(HttpStatus.NO_CONTENT)
  webError(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-cron-timestamp') timestampHeader: string | undefined,
    @Headers('x-cron-signature') signatureHeader: string | undefined,
    @Body() body: Record<string, unknown>,
  ): void {
    verifyCronRequest({ secret: loadCronSecret(), timestampHeader, signatureHeader, rawBody: req.rawBody ?? Buffer.alloc(0) });
    const route = clean(body.route, /^[\w\-/[\].()@]{1,120}$/);
    this.logger.error(`Page or job failed at ${route} (${clean(body.type, /^[a-z]{1,20}$/)}): reference ${clean(body.digest, /^[\w@;.-]{1,60}$/)}`);
  }
}
