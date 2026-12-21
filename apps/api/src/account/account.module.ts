import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module.js';
import { EmailModule } from '../email/email.module.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';

/** SCR-09 account flows that need email: password reset and researcher registration. */
@Module({
  imports: [PrismaModule, EmailModule],
  controllers: [AccountController],
  providers: [AccountService],
})
export class AccountModule {}
