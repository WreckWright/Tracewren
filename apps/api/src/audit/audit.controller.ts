import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard.js';
import { TenantScopeGuard } from '../tenant-scope.guard.js';
import { CurrentOrganization } from '../auth/decorators/current-org.decorator.js';

@Controller('v1/audit')
@UseGuards(SessionAuthGuard, TenantScopeGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  /** Public Endpoint (FR-8.5d): Publishes active and rotated Ed25519 checkpoint public keys. */
  @Public()
  @Get('checkpoint-keys')
  getCheckpointKeys() {
    return this.auditService.getCheckpointKeys();
  }

  /** Authenticated Tenant Endpoint: Lists recent audit ledger events (without internal salts). */
  @Get('events')
  async listEvents(
    @CurrentOrganization('id') orgId: string,
    @Query('limit') limit?: string,
  ) {
    const parsed = limit ? parseInt(limit, 10) : 50;
    const clamped = Number.isNaN(parsed) ? 50 : Math.min(Math.max(parsed, 1), 100);
    return this.auditService.listAuditEvents(orgId, clamped);
  }

  /** Authenticated Tenant Endpoint (SCR-12): Verifies hash-chain continuity and Ed25519 signatures. */
  @Get('verify')
  async verifyChain(
    @CurrentOrganization('id') orgId: string,
    @CurrentOrganization('slug') orgSlug: string,
  ) {
    return this.auditService.verifyOrganizationChain(orgId, orgSlug);
  }
}
