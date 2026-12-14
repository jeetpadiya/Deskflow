import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type CalendarBlockDocument = HydratedDocument<CalendarBlock>;

@Schema({ timestamps: true })
export class CalendarBlock {
  @Prop({ type: Types.ObjectId, ref: 'Business', required: true, index: true })
  businessId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Staff', required: false, index: true })
  staffId?: Types.ObjectId;

  @Prop({ required: true })
  externalEventId: string;

  @Prop({ default: 'External calendar event' })
  title: string;

  @Prop({ required: true })
  startTime: Date;

  @Prop({ required: true })
  endTime: Date;
}

export const CalendarBlockSchema = SchemaFactory.createForClass(CalendarBlock);
CalendarBlockSchema.index(
  { businessId: 1, externalEventId: 1 },
  { unique: true },
);
CalendarBlockSchema.index({ businessId: 1, startTime: 1, endTime: 1 });
