import { IsIn } from 'class-validator';
import type { LeadStatus } from '../schemas/lead.schema.js';

export class UpdateLeadStatusDto {
  @IsIn(['new', 'contacted', 'qualified', 'booked', 'lost'])
  status: LeadStatus;
}

