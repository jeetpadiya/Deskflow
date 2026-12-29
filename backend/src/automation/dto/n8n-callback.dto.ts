import {
  IsMongoId,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class N8nCallbackDto {
  @IsMongoId()
  businessId: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  event: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  metadata?: Record<string, unknown>;
}
