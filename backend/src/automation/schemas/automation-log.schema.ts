import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type AutomationLogDocument = HydratedDocument<AutomationLog>;

export type AutomationStatus = 'sent' | 'failed' | 'callback_received';

@Schema({ timestamps: true })
export class AutomationLog {
  @Prop({ type: Types.ObjectId, ref: 'Business', required: true, index: true })
  businessId: Types.ObjectId;

  @Prop({ required: true })
  event: string;

  @Prop()
  targetUrl?: string;

  @Prop({ type: MongooseSchema.Types.Mixed })
  payload?: Record<string, unknown>;

  @Prop({
    type: String,
    required: true,
    enum: ['sent', 'failed', 'callback_received'],
  })
  status: AutomationStatus;

  @Prop()
  responseCode?: number;

  @Prop()
  errorMessage?: string;
}

export const AutomationLogSchema = SchemaFactory.createForClass(AutomationLog);

AutomationLogSchema.index({ businessId: 1, createdAt: -1, _id: -1 });
