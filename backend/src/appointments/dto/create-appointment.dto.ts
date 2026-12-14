import {
  IsDateString,
  IsEmail,
  IsMongoId,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateAppointmentDto {
  @IsMongoId()
  businessId: string;

  @IsMongoId()
  serviceId: string;

  @IsOptional()
  @IsMongoId()
  staffId?: string;

  @IsString()
  customerName: string;

  @IsEmail()
  customerEmail: string;

  @IsString()
  customerPhone: string;

  @IsDateString()
  startTime: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

