import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { KeysService } from './keys.service.js';
import { RegisterUserKeyDto } from './dto/register-user-key.dto.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { SessionAuthGuard } from '../auth/guards/session-auth.guard.js';
import { StepUpMfaGuard } from '../auth/guards/step-up-mfa.guard.js';
import { TenantScopeGuard } from '../tenant-scope.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CurrentOrganization } from '../auth/decorators/current-org.decorator.js';

@Controller('v1')
export class KeysController {
  constructor(private readonly keysService: KeysService) {}

  @UseGuards(SessionAuthGuard)
  @Post('keys')
  @HttpCode(HttpStatus.CREATED)
  registerKey(@CurrentUser('id') userId: string, @Body() dto: RegisterUserKeyDto) {
    return this.keysService.registerUserKey(userId, dto);
  }

  @UseGuards(SessionAuthGuard)
  @Get('keys')
  listKeys(@CurrentUser('id') userId: string) {
    return this.keysService.listUserKeys(userId);
  }

  @UseGuards(SessionAuthGuard, StepUpMfaGuard)
  @Post('keys/:keyId/revoke')
  @HttpCode(HttpStatus.OK)
  revokeKey(
    @CurrentUser('id') userId: string,
    @Param('keyId', new ParseUUIDPipe()) keyId: string,
  ) {
    return this.keysService.revokeUserKey(userId, keyId);
  }

  @Public()
  @Get('programs/:slug/pgp-key.asc')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  getProgramKeyring(@Param('slug') slug: string) {
    return this.keysService.getProgramPublicKeyringArmor(slug);
  }

  @UseGuards(SessionAuthGuard, TenantScopeGuard)
  @Get('reports/:id/secure')
  getRecipientScopedReport(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentOrganization('id') orgId: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    const role = (req as any).activeMembership?.role;
    return this.keysService.getRecipientScopedReport(id, orgId, userId, role);
  }
}
