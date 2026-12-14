import {
  IsDateString,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpsertCalendarBlockDto {
  @IsMongoId()
  businessId: string;

  @IsOptional()
  @IsMongoId()
  staffId?: string;

  @IsString()
  @IsNotEmpty()
  externalEventId: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsDateString()
  startTime: string;

  @IsDateString()
  endTime: string;
}
