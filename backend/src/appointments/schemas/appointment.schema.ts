import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AppointmentDocument = HydratedDocument<Appointment>;

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type PaymentStatus = 'none' | 'pending' | 'paid' | 'refunded';

@Schema({ timestamps: true })
export class Appointment {
  @Prop({ type: Types.ObjectId, ref: 'Business', required: true, index: true })
  businessId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Service', required: true })
  serviceId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Staff', required: false, index: true })
  staffId?: Types.ObjectId;

  @Prop({ required: true, trim: true })
  customerName: string;

  @Prop({ required: true, trim: true, lowercase: true })
  customerEmail: string;

  @Prop({ required: true, trim: true })
  customerPhone: string;

  @Prop({ required: true })
  startTime: Date;

  @Prop({ required: true })
  endTime: Date;

  @Prop({
    required: true,
    enum: ['pending', 'confirmed', 'completed', 'cancelled', 'no_show'],
    default: 'confirmed',
  })
  status: AppointmentStatus;

  @Prop({ trim: true })
  notes?: string;

  @Prop({ unique: true, sparse: true, index: true })
  manageToken?: string;

  @Prop({
    required: true,
    enum: ['none', 'pending', 'paid', 'refunded'],
    default: 'none',
  })
  paymentStatus: PaymentStatus;

  @Prop({ required: true, min: 0, default: 0 })
  depositAmount: number;

  @Prop()
  razorpayOrderId?: string;

  @Prop()
  razorpayPaymentId?: string;
}

export const AppointmentSchema = SchemaFactory.createForClass(Appointment);
AppointmentSchema.index({ businessId: 1, startTime: 1, endTime: 1 });

