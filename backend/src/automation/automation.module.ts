import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { AutomationController } from './automation.controller.js';
import { AutomationService } from './automation.service.js';
import {
  AutomationLog,
  AutomationLogSchema,
} from './schemas/automation-log.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AutomationLog.name, schema: AutomationLogSchema },
    ]),
    AuthModule,
  ],
  controllers: [AutomationController],
  providers: [AutomationService],
  exports: [AutomationService],
})
export class AutomationModule {}
