import {
  IsDateString,
  IsEmail,
  IsMongoId,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateAppointmentDto {
  @IsMongoId()
  businessId: string;

  @IsMongoId()
  serviceId: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsMongoId()
  staffId?: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  customerName: string;

  @IsEmail()
  customerEmail: string;

  @IsString()
  @Matches(/^(?=(?:\D*\d){6})[+\d() .-]{6,32}$/)
  customerPhone: string;

  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  startTime: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
