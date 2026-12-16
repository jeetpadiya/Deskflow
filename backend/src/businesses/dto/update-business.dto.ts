import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  EmailTemplatesConfigDto,
  N8nWebhookConfigDto,
  WorkingHourDto,
} from './create-business.dto.js';

export class UpdateBusinessDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug must contain lowercase letters, numbers, or hyphens',
  })
  slug?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkingHourDto)
  workingHours?: WorkingHourDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => N8nWebhookConfigDto)
  n8nWebhooks?: N8nWebhookConfigDto;

  @IsOptional()
  @IsInt()
  @Min(0)
  cancellationWindowHours?: number;

  @IsOptional()
  @IsIn(['dark', 'light', 'system'])
  theme?: 'dark' | 'light' | 'system';

  @IsOptional()
  @ValidateNested()
  @Type(() => EmailTemplatesConfigDto)
  emailTemplates?: EmailTemplatesConfigDto;
}
