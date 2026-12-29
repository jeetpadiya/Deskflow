import { IsIn, IsMongoId, IsUrl, Matches, MaxLength } from 'class-validator';
import type { AutomationEvent } from '../automation.service.js';

export class TestWebhookDto {
  @IsMongoId()
  businessId: string;

  @IsUrl({ require_tld: false })
  targetUrl: string;

  @IsIn(['lead.created', 'appointment.booked', 'appointment.status_changed'])
  @Matches(/\S/)
  @MaxLength(200)
  event: AutomationEvent;
}
