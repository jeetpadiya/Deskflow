import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  businessName: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  passwordHash: string;

  @Prop({ type: String, default: null })
  refreshTokenHash: string | null;

  @Prop({ required: true, default: 'owner' })
  role: string;

  @Prop({ type: Types.ObjectId, ref: 'Business', required: false })
  businessId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Staff', required: false })
  staffId?: Types.ObjectId;
}

export const UserSchema = SchemaFactory.createForClass(User);
