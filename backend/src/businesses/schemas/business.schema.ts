import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type BusinessDocument = HydratedDocument<Business>;

@Schema({ _id: false })
export class WorkingHour {
  @Prop({ required: true, min: 0, max: 6 })
  dayOfWeek: number;

  @Prop({ required: true, default: '09:00' })
  openTime: string;

  @Prop({ required: true, default: '17:00' })
  closeTime: string;

  @Prop({ default: false })
  isClosed: boolean;
}

@Schema({ _id: false })
export class N8nWebhookConfig {
  @Prop()
  leadCreatedUrl?: string;

  @Prop()
  appointmentBookedUrl?: string;

  @Prop()
  appointmentStatusChangedUrl?: string;
}

@Schema({ timestamps: true })
export class Business {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  slug: string;

  @Prop({ required: true, default: 'UTC' })
  timezone: string;

  @Prop({ trim: true })
  phone?: string;

  @Prop({ trim: true, lowercase: true })
  email?: string;

  @Prop({ type: [WorkingHour], default: [] })
  workingHours: WorkingHour[];

  @Prop({ type: N8nWebhookConfig, default: {} })
  n8nWebhooks: N8nWebhookConfig;

  @Prop({ required: true, min: 0, default: 12 })
  cancellationWindowHours: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const BusinessSchema = SchemaFactory.createForClass(Business);
