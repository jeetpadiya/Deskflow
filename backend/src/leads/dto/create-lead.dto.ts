import {
  IsEmail,
  IsIn,
  IsMongoId,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { LeadSource } from '../schemas/lead.schema.js';

export class CreateLeadDto {
  @IsMongoId()
  businessId: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  name: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsEmail()
  email?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^(?=(?:\D*\d){6})[+\d() .-]{6,32}$/)
  phone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['website_form', 'missed_call', 'instagram', 'google', 'other'])
  source?: LeadSource;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  message?: string;
}
