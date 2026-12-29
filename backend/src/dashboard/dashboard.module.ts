import { Controller, Get, Module, Query, UseGuards } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Appointment,
  AppointmentSchema,
} from '../appointments/schemas/appointment.schema.js';
import { AuthModule } from '../auth/auth.module.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { CurrentUser, type TenantUser } from '../auth/tenant-access.js';
import {
  AutomationLog,
  AutomationLogSchema,
} from '../automation/schemas/automation-log.schema.js';
import { BusinessesModule } from '../businesses/businesses.module.js';
import { Lead, LeadSchema } from '../leads/schemas/lead.schema.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
@UseGuards(JwtCookieGuard)
class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @Get('summary')
  summary(
    @CurrentUser() user: TenantUser,
    @Query('businessId') businessId: string,
  ) {
    return this.dashboard.summary(user, businessId);
  }
}

@Module({
  imports: [
    AuthModule,
    BusinessesModule,
    MongooseModule.forFeature([
      { name: Appointment.name, schema: AppointmentSchema },
      { name: Lead.name, schema: LeadSchema },
      { name: AutomationLog.name, schema: AutomationLogSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
