import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type AppointmentDocument = HydratedDocument<Appointment>;

export type AppointmentStatus =
  'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export type PaymentStatus =
  | 'none'
  | 'pending'
  | 'paid'
  | 'refund_pending'
  | 'refund_failed'
  | 'refunded'
  | 'expired';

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
    type: String,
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
    type: String,
    enum: [
      'none',
      'pending',
      'paid',
      'refund_pending',
      'refund_failed',
      'refunded',
      'expired',
    ],
    default: 'none',
  })
  paymentStatus: PaymentStatus;

  @Prop({ required: true, min: 0, default: 0 })
  depositAmount: number;

  @Prop()
  holdExpiresAt?: Date;

  @Prop()
  reconcileAt?: Date;

  @Prop()
  razorpayRefundId?: string;

  @Prop()
  razorpayOrderId?: string;

  @Prop()
  razorpayPaymentId?: string;
}

export const AppointmentSchema = SchemaFactory.createForClass(Appointment);
AppointmentSchema.index({ businessId: 1, startTime: 1, endTime: 1 });

AppointmentSchema.index({ businessId: 1, startTime: 1, _id: 1 });
AppointmentSchema.index({ businessId: 1, staffId: 1, startTime: 1, _id: 1 });
AppointmentSchema.index({ paymentStatus: 1, holdExpiresAt: 1 });
AppointmentSchema.index({ reconcileAt: 1 }, { sparse: true });
AppointmentSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
AppointmentSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true, sparse: true },
);

AppointmentSchema.index({ businessId: 1, status: 1, startTime: 1, _id: 1 });
