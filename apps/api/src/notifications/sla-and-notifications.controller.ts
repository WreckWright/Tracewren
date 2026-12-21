import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { MembershipRole } from '@prisma/client';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard.js';
import { TenantScopeGuard } from '../tenant-scope.guard.js';
import { CurrentOrganization } from '../auth/decorators/current-org.decorator.js';
import { SlaAndNotificationsService } from './sla-and-notifications.service.js';
import {
  DispatchOutboxDto,
} from './dto/sla-and-notifications.dto.js';

@Controller('v1')
@UseGuards(SessionAuthGuard, TenantScopeGuard)
export class SlaAndNotificationsController {
  constructor(private readonly slaAndNotifications: SlaAndNotificationsService) {}

  @Post('notifications/dispatch')
  @HttpCode(HttpStatus.OK)
  dispatchOutbox(
    @CurrentOrganization('id') orgId: string,
    @Req() req: Request,
    @Body() dto: DispatchOutboxDto,
  ) {
    const role = (req as { activeMembership?: { role?: MembershipRole } }).activeMembership?.role;
    return this.slaAndNotifications.dispatchPendingOutbox(orgId, role, dto?.limit ?? 25);
  }
}
