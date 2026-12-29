import { IsDateString, Matches } from 'class-validator';

export class RescheduleAppointmentDto {
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  startTime: string;
}
