import { Module } from '@nestjs/common';
import { PrismaModule } from '../database/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { SlaAndNotificationsController } from './sla-and-notifications.controller.js';
import { SlaAndNotificationsService } from './sla-and-notifications.service.js';

@Module({
  imports: [PrismaModule, AuditModule, AuthModule],
  controllers: [SlaAndNotificationsController],
  providers: [SlaAndNotificationsService],
  exports: [SlaAndNotificationsService],
})
export class NotificationsModule {}
