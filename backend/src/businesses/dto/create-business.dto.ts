import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  IsTimeZone,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class WorkingHourDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/, { message: 'openTime must be HH:mm' })
  openTime: string;

  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/, {
    message: 'closeTime must be HH:mm',
  })
  closeTime: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isClosed?: boolean;
}

export class N8nWebhookConfigDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsUrl({ require_tld: false })
  leadCreatedUrl?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsUrl({ require_tld: false })
  appointmentBookedUrl?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsUrl({ require_tld: false })
  appointmentStatusChangedUrl?: string;
}

export class StatusEmailTemplateDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  subject: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(5000)
  body: string;
}

export class EmailTemplatesConfigDto {
  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  confirmed?: StatusEmailTemplateDto;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  completed?: StatusEmailTemplateDto;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  cancelled?: StatusEmailTemplateDto;

  @ValidateIf((_, value) => value !== undefined)
  @ValidateNested()
  @Type(() => StatusEmailTemplateDto)
  no_show?: StatusEmailTemplateDto;
}

export class CreateBusinessDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  name: string;

  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug must contain lowercase letters, numbers, or hyphens',
  })
  @MaxLength(80)
  slug: string;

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
