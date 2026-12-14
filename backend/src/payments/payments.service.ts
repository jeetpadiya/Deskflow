import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

@Injectable()
export class PaymentsService {
  constructor(private readonly configService: ConfigService) {}

  getKeyId(): string {
    const keyId = this.configService.get<string>('RAZORPAY_KEY_ID');
    if (!keyId) {
      throw new ServiceUnavailableException('Razorpay key ID is not configured');
    }
    return keyId;
  }

  private getAuthHeader(): string {
    const keyId = this.getKeyId();
    const keySecret = this.configService.get<string>('RAZORPAY_KEY_SECRET');
    if (!keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay key secret is not configured',
      );
    }
    return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
  }

  async createOrder(
    amountInRupees: number,
    receipt: string,
  ): Promise<RazorpayOrder> {
    const amountPaise = Math.round(amountInRupees * 100);
    if (amountPaise < 100) {
      throw new BadRequestException('Minimum deposit amount is ₹1');
    }

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: this.getAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: receipt.slice(0, 40),
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new ServiceUnavailableException(
        `Razorpay order creation failed: ${text}`,
      );
    }

    return (await res.json()) as RazorpayOrder;
  }

  verifyPaymentSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }): boolean {
    const keySecret = this.configService.get<string>('RAZORPAY_KEY_SECRET');
    if (!keySecret) {
      throw new ServiceUnavailableException(
        'Razorpay key secret is not configured',
      );
    }

    const expected = createHmac('sha256', keySecret)
      .update(`${params.orderId}|${params.paymentId}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(params.signature, 'utf8');
    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }

    return timingSafeEqual(expectedBuf, providedBuf);
  }

  async refundPayment(paymentId: string): Promise<void> {
    const res = await fetch(
      `https://api.razorpay.com/v1/payments/${paymentId}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: this.getAuthHeader(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      },
    );

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      throw new ServiceUnavailableException(`Razorpay refund failed: ${text}`);
    }
  }
}
