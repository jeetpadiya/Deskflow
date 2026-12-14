import { IsMongoId, IsNotEmpty, IsString } from 'class-validator';

export class VerifyPaymentDto {
  @IsMongoId()
  appointmentId: string;

  @IsString()
  @IsNotEmpty()
  razorpayOrderId: string;

  @IsString()
  @IsNotEmpty()
  razorpayPaymentId: string;

  @IsString()
  @IsNotEmpty()
  razorpaySignature: string;
}
