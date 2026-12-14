import { IsIn } from 'class-validator';
import type { AppointmentStatus } from '../schemas/appointment.schema.js';

export class UpdateAppointmentStatusDto {
  @IsIn(['pending', 'confirmed', 'completed', 'cancelled', 'no_show'])
  status: AppointmentStatus;
}

