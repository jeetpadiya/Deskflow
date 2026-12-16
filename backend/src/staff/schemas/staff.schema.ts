import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type StaffDocument = HydratedDocument<Staff>;

export type InviteStatus = 'none' | 'pending' | 'accepted';

@Schema({ timestamps: true })
export class Staff {
  @Prop({ type: Types.ObjectId, ref: 'Business', required: true, index: true })
  businessId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ trim: true })
  roleTitle?: string;

  @Prop({ trim: true, lowercase: true })
  email?: string;

  @Prop({ type: [Types.ObjectId], ref: 'Service', default: [] })
  serviceIds: Types.ObjectId[];

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ unique: true, sparse: true, index: true })
  inviteToken?: string;

  @Prop({
    required: true,
    enum: ['none', 'pending', 'accepted'],
    default: 'none',
  })
  inviteStatus: InviteStatus;
}

export const StaffSchema = SchemaFactory.createForClass(Staff);
