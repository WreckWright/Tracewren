import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { MembershipRole } from '@prisma/client';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard.js';
import { TenantScopeGuard } from '../tenant-scope.guard.js';
import { CurrentOrganization } from '../auth/decorators/current-org.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { SlaAndNotificationsService } from './sla-and-notifications.service.js';
import {
  DispatchOutboxDto,
  MarkDuplicateReportDto,
  ToggleCapacityPauseDto,
} from './dto/sla-and-notifications.dto.js';

@Controller('v1')
@UseGuards(SessionAuthGuard, TenantScopeGuard)
export class SlaAndNotificationsController {
  constructor(private readonly slaAndNotifications: SlaAndNotificationsService) {}

  @Post('reports/:id/duplicate')
  @HttpCode(HttpStatus.OK)
  markDuplicate(
    @Param('id', new ParseUUIDPipe()) reportId: string,
    @CurrentOrganization('id') orgId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
    @Body() dto: MarkDuplicateReportDto,
  ) {
    const role = (req as { activeMembership?: { role?: MembershipRole } }).activeMembership?.role;
    return this.slaAndNotifications.markReportDuplicate(orgId, reportId, userId, role, dto);
  }

  @Post('reports/:id/capacity-pause')
  @HttpCode(HttpStatus.OK)
  toggleCapacityPause(
    @Param('id', new ParseUUIDPipe()) reportId: string,
    @CurrentOrganization('id') orgId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
    @Body() dto: ToggleCapacityPauseDto,
  ) {
    const role = (req as { activeMembership?: { role?: MembershipRole } }).activeMembership?.role;
    return this.slaAndNotifications.toggleCapacityPause(orgId, reportId, userId, role, dto.paused);
  }

  @Post('sla/run-sweeps')
  @HttpCode(HttpStatus.OK)
  runSlaSweeps(
    @CurrentOrganization('id') orgId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    const role = (req as { activeMembership?: { role?: MembershipRole } }).activeMembership?.role;
    return this.slaAndNotifications.runSlaTimeoutSweeps(orgId, userId, role);
  }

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
