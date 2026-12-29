import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { AutomationModule } from '../automation/automation.module.js';
import { BusinessesModule } from '../businesses/businesses.module.js';
import { ServicesModule } from '../services/services.module.js';
import { Staff, StaffSchema } from './schemas/staff.schema.js';
import { StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Staff.name, schema: StaffSchema }]),
    AuthModule,
    BusinessesModule,
    ServicesModule,
    AutomationModule,
  ],
  controllers: [StaffController],
  providers: [StaffService],
  exports: [StaffService],
})
export class StaffModule {}
