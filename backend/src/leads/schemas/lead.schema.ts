import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type LeadDocument = HydratedDocument<Lead>;

export type LeadSource =
  'website_form' | 'missed_call' | 'instagram' | 'google' | 'other';

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'booked' | 'lost';

@Schema({ timestamps: true })
export class Lead {
  @Prop({ type: Types.ObjectId, ref: 'Business', required: true, index: true })
  businessId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true, lowercase: true })
  email?: string;

  @Prop({ trim: true })
  phone?: string;

  @Prop({
    required: true,
    type: String,
    enum: ['website_form', 'missed_call', 'instagram', 'google', 'other'],
    default: 'website_form',
  })
  source: LeadSource;

  @Prop({
    required: true,
    type: String,
    enum: ['new', 'contacted', 'qualified', 'booked', 'lost'],
    default: 'new',
  })
  status: LeadStatus;

  @Prop({ trim: true })
  message?: string;
}

export const LeadSchema = SchemaFactory.createForClass(Lead);

LeadSchema.index({ businessId: 1, createdAt: -1, _id: -1 });

LeadSchema.index({ businessId: 1, status: 1, createdAt: -1, _id: -1 });
