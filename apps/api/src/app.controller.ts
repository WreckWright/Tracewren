import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AppService } from './app.service.js';
import { SessionAuthGuard } from './auth/guards/session-auth.guard.js';
import { TenantScopeGuard } from './tenant-scope.guard.js';
import { Public } from './auth/decorators/public.decorator.js';
import { CurrentOrganization } from './auth/decorators/current-org.decorator.js';
import { CurrentUser } from './auth/decorators/current-user.decorator.js';
import {
  AssignDefenderDto,
  CreateProgramDto,
  CreateWorkspaceReportDto,
  PatchCvssDto,
  PostDiscussionDto,
  PostRemediationDto,
  RecordRetestDto,
  SaveOrgGithubDto,
  VerifyOrgGithubCommitDto,
} from './app-mutations.dto.js';

const SAFE_EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const SAFE_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,79}$/i;

function sanitizeSecurityContact(contact?: string): string {
  const trimmed = typeof contact === 'string' ? contact.trim() : '';
  return SAFE_EMAIL_REGEX.test(trimmed) ? trimmed : 'security@caulvyn.com';
}

function sanitizeProgramSlug(slug: string): string {
  const trimmed = typeof slug === 'string' ? slug.trim() : '';
  return SAFE_SLUG_REGEX.test(trimmed) ? trimmed : 'program';
}

@Controller()
@UseGuards(SessionAuthGuard, TenantScopeGuard)
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @Public()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('v1/public/programs')
  @Public()
  async getPublicPrograms() {
    return this.appService.getPublicPrograms();
  }

  @Get('v1/public/programs/:slug')
  @Public()
  async getPublicProgramBySlug(@Param('slug') slug: string) {
    return this.appService.getPublicProgramBySlug(slug);
  }

  @Get('v1/programs')
  async getPrograms(@CurrentOrganization('id') orgId: string) {
    return this.appService.getPrograms(orgId);
  }

  @Post('v1/programs')
  async createProgram(
    @CurrentUser('id') userId: string,
    @CurrentOrganization('id') orgId: string,
    @Body() body: CreateProgramDto,
  ) {
    return this.appService.createProgram({ ...body, organizationId: orgId, orgSlug: undefined }, userId);
  }

  @Get('v1/defenders')
  async getDefenders(@CurrentOrganization('id') orgId: string) {
    return this.appService.getDefenders(orgId);
  }

  @Delete('v1/defenders/:id')
  async revokeDefender(@Param('id') id: string, @CurrentUser('id') userId: string, @CurrentOrganization('id') orgId: string) {
    return this.appService.revokeDefender(id, orgId, userId);
  }

  @Get('v1/reports')
  async getReports(@CurrentOrganization('id') orgId: string) {
    return this.appService.getReports(orgId);
  }

  @Post('v1/reports')
  async createReport(@CurrentOrganization('id') orgId: string, @Body() body: CreateWorkspaceReportDto) {
    return this.appService.createReport({ ...body, organizationId: orgId, orgSlug: undefined });
  }

  @Patch('v1/reports/:id/cvss')
  async patchCvss(@Param('id') id: string, @CurrentOrganization('id') orgId: string, @Body() body: PatchCvssDto) {
    return this.appService.patchCvss(id, body, orgId);
  }

  @Patch('v1/reports/:id/assign')
  async assignDefender(@Param('id') id: string, @CurrentOrganization('id') orgId: string, @Body() body: AssignDefenderDto) {
    return this.appService.assignDefender(id, body, orgId);
  }

  @Get('v1/reports/:id/discussions')
  async getDiscussions(@Param('id') id: string, @CurrentOrganization('id') orgId: string) {
    return this.appService.getDiscussions(id, orgId);
  }

  @Post('v1/reports/:id/discussions')
  async postDiscussion(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentOrganization('id') orgId: string,
    @Body() body: PostDiscussionDto,
  ) {
    return this.appService.postDiscussion(id, { ...body, organizationId: orgId, userId }, orgId);
  }

  @Get('v1/reports/:id/remediation')
  async getRemediation(@Param('id') id: string, @CurrentOrganization('id') orgId: string) {
    return this.appService.getRemediation(id, orgId);
  }

  @Post('v1/reports/:id/remediation')
  async postRemediation(@Param('id') id: string, @CurrentOrganization('id') orgId: string, @Body() body: PostRemediationDto) {
    return this.appService.postRemediation(id, body, orgId);
  }

  @Post('v1/reports/:id/retest')
  async recordRetest(@Param('id') id: string, @CurrentOrganization('id') orgId: string, @Body() body: RecordRetestDto) {
    return this.appService.recordRetest(id, body, orgId);
  }

  @Get('v1/organizations/:id/github')
  async getOrgGithub(@Param('id') orgId: string, @CurrentUser('id') userId: string) {
    return this.appService.getOrgGithub(orgId, userId);
  }

  @Post('v1/organizations/:id/github')
  async saveOrgGithub(@Param('id') orgId: string, @CurrentUser('id') userId: string, @Body() body: SaveOrgGithubDto) {
    return this.appService.saveOrgGithub(orgId, body, userId);
  }

  @Post('v1/organizations/:id/github/verify-commit')
  async verifyOrgGithubCommit(
    @Param('id') orgId: string,
    @CurrentUser('id') userId: string,
    @Body() body: VerifyOrgGithubCommitDto,
  ) {
    return this.appService.verifyOrgGithubCommit(orgId, userId, body);
  }

  @Get('.well-known/security.txt')
  @Public()
  @Header('Content-Type', 'text/plain; charset=utf-8')
  getWellKnownSecurityTxt(@Query('contact') contact?: string): string {
    const contactEmail = sanitizeSecurityContact(contact);
    return `# RFC 9116 Security Policy for BugBountyTrack
Contact: mailto:${contactEmail}
Contact: https://caulvyn.com/workspace
Expires: 2027-12-31T23:59:59.000Z
Encryption: https://caulvyn.com/pgp-key.asc
Acknowledgments: https://caulvyn.com/hall-of-fame
Policy: https://caulvyn.com/disclosure-policy
Preferred-Languages: en
Canonical: https://caulvyn.com/.well-known/security.txt
Hiring: https://caulvyn.com/careers
`;
  }

  @Get('v1/programs/:slug/security.txt')
  @Public()
  @Header('Content-Type', 'text/plain; charset=utf-8')
  getProgramSecurityTxt(
    @Param('slug') slug: string,
    @Query('contact') contact?: string,
  ): string {
    const safeSlug = sanitizeProgramSlug(slug);
    const contactEmail = sanitizeSecurityContact(contact);
    return `# RFC 9116 Security Policy for ${safeSlug}
Contact: mailto:${contactEmail}
Contact: https://caulvyn.com/workspace
Expires: 2027-12-31T23:59:59.000Z
Encryption: https://caulvyn.com/api/v1/programs/${safeSlug}/pgp-key.asc
Acknowledgments: https://caulvyn.com/programs/${safeSlug}/hall-of-fame
Policy: https://caulvyn.com/programs/${safeSlug}/policy
Preferred-Languages: en
Canonical: https://caulvyn.com/api/v1/programs/${safeSlug}/security.txt
`;
  }
}
