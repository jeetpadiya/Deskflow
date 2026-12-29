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

  @Prop()
  staffInvitedUrl?: string;
}

@Schema({ _id: false })
export class StatusEmailTemplate {
  @Prop({ required: true })
  subject: string;

  @Prop({ required: true })
  body: string;
}

@Schema({ _id: false })
export class EmailTemplatesConfig {
  @Prop({
    type: StatusEmailTemplate,
    default: () => ({
      subject: 'Appointment confirmed: {{serviceName}}',
      body: 'Hi {{customerName}}, your {{serviceName}} with {{businessName}} is confirmed for {{startTime}}. Manage your booking: {{manageUrl}}',
    }),
  })
  confirmed: StatusEmailTemplate;

  @Prop({
    type: StatusEmailTemplate,
    default: () => ({
      subject: 'Thanks for visiting {{businessName}}',
      body: 'Hi {{customerName}}, thank you for completing your {{serviceName}} with {{businessName}}. We appreciate your visit.',
    }),
  })
  completed: StatusEmailTemplate;

  @Prop({
    type: StatusEmailTemplate,
    default: () => ({
      subject: 'Appointment cancelled: {{serviceName}}',
      body: 'Hi {{customerName}}, your {{serviceName}} scheduled for {{startTime}} with {{businessName}} has been cancelled.',
    }),
  })
  cancelled: StatusEmailTemplate;

  @Prop({
    type: StatusEmailTemplate,
    default: () => ({
      subject: 'We missed you at {{businessName}}',
      body: 'Hi {{customerName}}, we missed you for your {{serviceName}} at {{startTime}}. You can book a new time anytime.',
    }),
  })
  no_show: StatusEmailTemplate;
}

@Schema({ timestamps: true })
export class Business {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerId: Types.ObjectId;

  @Prop({ type: Number, select: false })
  scheduleRevision?: number;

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

  @Prop({ required: true, enum: ['dark', 'light', 'system'], default: 'dark' })
  theme: 'dark' | 'light' | 'system';

  @Prop({ type: EmailTemplatesConfig, default: () => ({}) })
  emailTemplates: EmailTemplatesConfig;

  @Prop({ default: true })
  isActive: boolean;
}

export const BusinessSchema = SchemaFactory.createForClass(Business);
