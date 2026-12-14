import {
  IsEmail,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
} from 'class-validator';
import type { LeadSource } from '../schemas/lead.schema.js';

export class CreateLeadDto {
  @IsMongoId()
  businessId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(['website_form', 'missed_call', 'instagram', 'google', 'other'])
  source?: LeadSource;

  @IsOptional()
  @IsString()
  message?: string;
}
