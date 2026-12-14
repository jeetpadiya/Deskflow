import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { AutomationModule } from '../automation/automation.module.js';
import { BusinessesModule } from '../businesses/businesses.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { ServicesModule } from '../services/services.module.js';
import { StaffModule } from '../staff/staff.module.js';
import { AppointmentsController } from './appointments.controller.js';
import { AppointmentsService } from './appointments.service.js';
import {
  Appointment,
  AppointmentSchema,
} from './schemas/appointment.schema.js';
import {
  CalendarBlock,
  CalendarBlockSchema,
} from './schemas/calendar-block.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Appointment.name, schema: AppointmentSchema },
      { name: CalendarBlock.name, schema: CalendarBlockSchema },
    ]),
    AuthModule,
    BusinessesModule,
    ServicesModule,
    StaffModule,
    PaymentsModule,
    AutomationModule,
  ],
  controllers: [AppointmentsController],
  providers: [AppointmentsService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
