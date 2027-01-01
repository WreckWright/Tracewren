import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module.js';
import { EmailModule } from '../email/email.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { KeysModule } from '../keys/keys.module.js';
import { AccountController } from './account.controller.js';
import { AccountExportService } from './account-export.service.js';
import { AccountService } from './account.service.js';
import { LegalController, SecurityController } from './security.controller.js';
import { SecurityService } from './security.service.js';

/** SCR-09 account flows that need email: password reset and researcher registration. */
@Module({
  imports: [PrismaModule, EmailModule, AuthModule, AuditModule, KeysModule],
  controllers: [AccountController, SecurityController, LegalController],
  providers: [AccountService, AccountExportService, SecurityService],
})
export class AccountModule {}
