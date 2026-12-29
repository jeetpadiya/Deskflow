import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  IsTimeZone,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  EmailTemplatesConfigDto,
  N8nWebhookConfigDto,
  WorkingHourDto,
} from './create-business.dto.js';

export class UpdateBusinessDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug must contain lowercase letters, numbers, or hyphens',
  })
  @MaxLength(80)
  slug?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsTimeZone()
  timezone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^(?=(?:\D*\d){6})[+\d() .-]{6,32}$/)
  phone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsEmail()
  email?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkingHourDto)
  @ArrayMaxSize(7)
  workingHours?: WorkingHourDto[];

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => N8nWebhookConfigDto)
  n8nWebhooks?: N8nWebhookConfigDto;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  cancellationWindowHours?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['dark', 'light', 'system'])
  theme?: 'dark' | 'light' | 'system';

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => EmailTemplatesConfigDto)
  emailTemplates?: EmailTemplatesConfigDto;
}
