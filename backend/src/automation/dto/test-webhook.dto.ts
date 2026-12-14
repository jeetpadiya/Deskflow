import { IsIn, IsMongoId, IsOptional, IsUrl } from 'class-validator';
import type { AutomationEvent } from '../automation.service.js';

export class TestWebhookDto {
  @IsOptional()
  @IsMongoId()
  businessId?: string;

  @IsUrl({ require_tld: false })
  targetUrl: string;

  @IsIn(['lead.created', 'appointment.booked', 'appointment.status_changed'])
  event: AutomationEvent;
}
