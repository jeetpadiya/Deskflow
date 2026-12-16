import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class WorkingHourDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'openTime must be HH:mm' })
  openTime: string;

  @IsString()
  @Matches(/^\d{2}:\d{2}$/, { message: 'closeTime must be HH:mm' })
  closeTime: string;

  @IsOptional()
  @IsBoolean()
  isClosed?: boolean;
}

export class N8nWebhookConfigDto {
  @IsOptional()
  @IsUrl({ require_tld: false })
  leadCreatedUrl?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  appointmentBookedUrl?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  appointmentStatusChangedUrl?: string;
}

export class StatusEmailTemplateDto {
  @IsString()
  subject: string;

  @IsString()
  body: string;
}

export class EmailTemplatesConfigDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  confirmed?: StatusEmailTemplateDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  completed?: StatusEmailTemplateDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  cancelled?: StatusEmailTemplateDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  no_show?: StatusEmailTemplateDto;
}

export class CreateBusinessDto {
  @IsString()
  name: string;

  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug must contain lowercase letters, numbers, or hyphens',
  })
  slug: string;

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

