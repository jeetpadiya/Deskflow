import {
  IsDateString,
  IsMongoId,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class UpsertCalendarBlockDto {
  @IsMongoId()
  businessId: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsMongoId()
  staffId?: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/\S/)
  @MaxLength(200)
  externalEventId: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  title?: string;

  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  startTime: string;

  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d\d:\d\d)$/)
  endTime: string;
}
