import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ServiceDocument = HydratedDocument<Service>;

@Schema({ timestamps: true })
export class Service {
  @Prop({ type: Types.ObjectId, ref: 'Business', required: true, index: true })
  businessId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  description?: string;

  @Prop({ required: true, min: 5, default: 30 })
  durationMinutes: number;

  @Prop({ required: true, min: 0, default: 0 })
  bufferMinutes: number;

  @Prop({ required: true, min: 0, default: 0 })
  price: number;

  @Prop({ required: true, min: 0, default: 0 })
  depositAmount: number;

  @Prop({ default: true })
  isActive: boolean;
}

export const ServiceSchema = SchemaFactory.createForClass(Service);

ServiceSchema.index({ businessId: 1, isActive: 1, name: 1 });
