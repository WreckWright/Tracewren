import { Body, Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { RequireStepUpMfa } from '../auth/decorators/step-up-mfa.decorator.js';
import { SessionAuthGuard, extractSessionToken } from '../auth/guards/session-auth.guard.js';
import { AccountExportService } from './account-export.service.js';
import { AcceptConsentDto, DeleteAccountDto, ExportMessagesDto, ExportPageDto, ReplaceAuthenticatorDto } from './dto/security.dto.js';
import { LEGAL_DOCUMENTS, readLegalDocument, type LegalSlug } from './legal.js';
import { SecurityService } from './security.service.js';

const sessionIdOf = (req: Request) => (req as unknown as { session: { id: string } }).session.id;

@Controller('auth')
@UseGuards(SessionAuthGuard)
export class SecurityController {
  constructor(
    private readonly security: SecurityService,
    private readonly exports: AccountExportService,
  ) {}

  @Get('sessions')
  sessions(@CurrentUser('id') userId: string, @Req() req: Request) {
    return this.security.listSessions(userId, sessionIdOf(req));
  }

  @Delete('sessions/others')
  endOthers(@CurrentUser('id') userId: string, @Req() req: Request) {
    return this.security.endOtherSessions(userId, sessionIdOf(req));
  }

  @Delete('sessions/:id')
  endSession(@CurrentUser('id') userId: string, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.security.endSession(userId, id);
  }

  @Get('recovery-codes')
  codes(@CurrentUser('id') userId: string) {
    return this.security.recoveryCodeStatus(userId);
  }

  @Post('recovery-codes')
  @RequireStepUpMfa()
  @HttpCode(HttpStatus.OK)
  createCodes(@CurrentUser('id') userId: string) {
    return this.security.createRecoveryCodes(userId);
  }

  @Post('mfa/replace')
  @HttpCode(HttpStatus.OK)
  replace(@CurrentUser('id') userId: string, @Req() req: Request, @Body() dto: ReplaceAuthenticatorDto) {
    return this.security.replaceAuthenticator(userId, sessionIdOf(req), dto);
  }

  @Get('consent')
  consentStatus(@CurrentUser('id') userId: string) {
    return this.security.getConsentStatus(userId);
  }

  @Post('consent')
  @HttpCode(HttpStatus.OK)
  acceptConsent(@CurrentUser('id') userId: string, @Body() dto: AcceptConsentDto) {
    return this.security.acceptCurrentConsent(userId, dto);
  }

  @Get('account/export')
  exportAccount(@CurrentUser('id') userId: string) {
    return this.security.exportAccountData(userId);
  }

  @Get('account/export/reports')
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  exportReports(@CurrentUser('id') userId: string, @Req() req: Request, @Query() query: ExportPageDto) {
    const token = extractSessionToken(req);
    if (!token) throw new UnauthorizedException('An active session is required.');
    return this.exports.reports(userId, token, query.after);
  }

  @Get('account/export/messages')
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  exportMessages(@CurrentUser('id') userId: string, @Query() query: ExportMessagesDto) {
    return this.exports.messages(userId, query.organizationId, query.after);
  }

  /** Workspaces that stop this person from leaving, or that close when they do. */
  @Get('account/owned-workspaces')
  ownedWorkspaces(@CurrentUser('id') userId: string) {
    return this.security.ownedWorkspaces(userId);
  }

  @Post('account/delete')
  @HttpCode(HttpStatus.OK)
  async deleteAccount(@CurrentUser('id') userId: string, @Body() dto: DeleteAccountDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.security.deleteAccount(userId, dto);
    res.clearCookie('caulvyn_session', { path: '/' });
    return result;
  }
}

@Public()
@Controller('v1/public/legal')
export class LegalController {
  /** Versions in force, so a sign-up form knows what to ask for. Null means not published yet. */
  @Get()
  versions() {
    return { terms: readLegalDocument('terms')?.version ?? null, privacy: readLegalDocument('privacy')?.version ?? null };
  }

  @Get(':doc')
  read(@Param('doc') doc: string) {
    const found = Object.hasOwn(LEGAL_DOCUMENTS, doc) ? readLegalDocument(doc as LegalSlug) : null;
    if (!found) throw new NotFoundException('This document has not been published yet.');
    return { version: found.version, markdown: found.markdown, sha256: found.sha256 };
  }
}
