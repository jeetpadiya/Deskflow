import { IsMongoId, IsNotEmpty, IsString, Matches } from 'class-validator';

export class VerifyPaymentDto {
  @IsMongoId()
  appointmentId: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^order_[a-zA-Z0-9]{1,80}$/)
  razorpayOrderId: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^pay_[a-zA-Z0-9]{1,80}$/)
  razorpayPaymentId: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-fA-F0-9]{64}$/)
  razorpaySignature: string;
}
