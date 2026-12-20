import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { KeysService } from './keys.service.js';
import { KeysController } from './keys.controller.js';
import { TenantScopeGuard } from '../tenant-scope.guard.js';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [KeysController],
  providers: [KeysService, TenantScopeGuard],
  exports: [KeysService],
})
export class KeysModule {}
