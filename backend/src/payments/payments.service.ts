import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
}
export interface Payment {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  amount_refunded?: number;
}
interface Refund {
  id: string;
  payment_id: string;
  status: string;
  amount: number;
}

@Injectable()
export class PaymentsService {
  constructor(private readonly config: ConfigService) {}

  private key(name: string) {
    const key = this.config.get<string>(name);
    if (!key)
      throw new ServiceUnavailableException(
        'Payment service is not configured',
      );
    return key;
  }

  getKeyId() {
    return this.key('RAZORPAY_KEY_ID');
  }

  private valid(body: Buffer | string, signature: string, secret: string) {
    if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
    return timingSafeEqual(
      createHmac('sha256', secret).update(body).digest(),
      Buffer.from(signature, 'hex'),
    );
  }

  verifyWebhook(raw: Buffer | undefined, signature: string | undefined) {
    if (
      !raw ||
      !signature ||
      !this.valid(raw, signature, this.key('RAZORPAY_WEBHOOK_SECRET'))
    )
      throw new UnauthorizedException('Invalid webhook signature');
  }

  verifyPaymentSignature(params: {
    orderId: string;
    paymentId: string;
    signature: string;
  }) {
    return this.valid(
      params.orderId + '|' + params.paymentId,
      params.signature,
      this.key('RAZORPAY_KEY_SECRET'),
    );
  }

  private async request<T>(
    path: string,
    body?: object,
    idempotencyKey?: string,
  ): Promise<T> {
    const credentials = this.getKeyId() + ':' + this.key('RAZORPAY_KEY_SECRET');
    try {
      const response = await fetch('https://api.razorpay.com/v1/' + path, {
        method: body ? 'POST' : 'GET',
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
        headers: {
          Authorization: 'Basic ' + Buffer.from(credentials).toString('base64'),
          'Content-Type': 'application/json',
          ...(idempotencyKey ? { 'X-Refund-Idempotency': idempotencyKey } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) throw new Error();
      return (await response.json()) as T;
    } catch {
      throw new ServiceUnavailableException('Payment provider unavailable');
    }
  }

  async createOrder(rupees: number, receipt: string) {
    const amount = Math.round(rupees * 100);
    if (!Number.isSafeInteger(amount) || amount < 100)
      throw new BadRequestException('Minimum deposit is ₹1');
    const order = await this.request<RazorpayOrder>('orders', {
      amount,
      currency: 'INR',
      receipt,
    });
    if (
      !/^order_[a-z0-9]+$/i.test(order.id) ||
      order.amount !== amount ||
      order.currency !== 'INR'
    )
      throw new ServiceUnavailableException('Invalid payment order');
    return order;
  }

  payment(id: string) {
    return this.request<Payment>('payments/' + encodeURIComponent(id));
  }
  async paymentsForOrder(id: string) {
    return (
      await this.request<{ items: Payment[] }>(
        'orders/' + encodeURIComponent(id) + '/payments',
      )
    ).items;
  }

  refundPayment(paymentId: string, receipt: string, amount: number) {
    return this.request<Refund>(
      'payments/' + encodeURIComponent(paymentId) + '/refund',
      { amount, receipt },
      receipt,
    );
  }
  refund(id: string) {
    return this.request<Refund>('refunds/' + encodeURIComponent(id));
  }
}
