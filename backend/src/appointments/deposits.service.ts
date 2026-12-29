import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PaymentsService, type Payment } from '../payments/payments.service.js';
import type { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import {
  Appointment,
  type AppointmentDocument,
} from './schemas/appointment.schema.js';
import { AppointmentNotifications } from './appointment-notifications.service.js';

const pending = { status: 'pending', paymentStatus: 'pending' } as const;
const released = { status: 'cancelled', paymentStatus: 'expired' } as const;
const later = (ms = 60000) => new Date(Date.now() + ms);

@Injectable()
export class DepositsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DepositsService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(
    @InjectModel(Appointment.name)
    private readonly visits: Model<AppointmentDocument>,
    private readonly provider: PaymentsService,
    private readonly notifications: AppointmentNotifications,
    private readonly config: ConfigService,
  ) {}

  expiresAt(startTime: Date) {
    const minutes = Number(this.config.get('BOOKING_HOLD_MINUTES') ?? 10);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60)
      throw new Error('Invalid BOOKING_HOLD_MINUTES');
    return new Date(
      Math.min(Date.now() + minutes * 60000, startTime.getTime()),
    );
  }

  async checkout(visit: AppointmentDocument) {
    try {
      const order = await this.provider.createOrder(
        visit.depositAmount,
        visit._id.toString(),
      );
      const saved = await this.visits
        .updateOne(
          { _id: visit._id, ...pending, holdExpiresAt: { $gt: new Date() } },
          { $set: { razorpayOrderId: order.id, reconcileAt: later() } },
        )
        .exec();
      if (!saved.matchedCount)
        throw new ConflictException('Booking hold expired');
      return {
        keyId: this.provider.getKeyId(),
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
      };
    } catch (error) {
      await this.visits
        .updateOne({ _id: visit._id, ...pending }, { $set: released })
        .exec();
      throw error;
    }
  }

  async verify(dto: VerifyPaymentDto) {
    const visit = await this.visits
      .findOne({ _id: dto.appointmentId, razorpayOrderId: dto.razorpayOrderId })
      .exec();
    if (!visit) throw new NotFoundException('Payment order not found');
    if (
      !this.provider.verifyPaymentSignature({
        orderId: dto.razorpayOrderId,
        paymentId: dto.razorpayPaymentId,
        signature: dto.razorpaySignature,
      })
    )
      throw new BadRequestException('Invalid payment signature');
    const payment = await this.provider.payment(dto.razorpayPaymentId);
    if (payment.id !== dto.razorpayPaymentId)
      throw new BadRequestException('Invalid payment');
    const result = await this.capture(visit, payment);
    if (result.status === 'cancelled')
      throw new ConflictException(
        'Booking cancelled or expired. Check refund status.',
      );
    return {
      _id: result._id,
      status: result.status,
      paymentStatus: result.paymentStatus,
      startTime: result.startTime,
    };
  }

  async webhook(raw: Buffer | undefined, signature: string | undefined) {
    this.provider.verifyWebhook(raw, signature);
    const event = JSON.parse(raw!.toString()) as {
      event?: string;
      payload?: { payment?: { entity?: Payment } };
    };
    if (event?.event === 'payment.captured' || event?.event === 'order.paid') {
      const p = event.payload?.payment?.entity;
      if (!p || typeof p.order_id !== 'string' || typeof p.id !== 'string')
        throw new BadRequestException('Missing payment');
      const visit = await this.visits
        .findOne({ razorpayOrderId: p.order_id })
        .exec();
      if (visit) await this.capture(visit, p);
    }
    return { received: true };
  }

  private async capture(visit: AppointmentDocument, payment: Payment) {
    if (
      !/^pay_[a-z0-9]+$/i.test(payment.id) ||
      !visit.razorpayOrderId ||
      payment.order_id !== visit.razorpayOrderId ||
      payment.currency !== 'INR' ||
      payment.amount !== Math.round(visit.depositAmount * 100)
    )
      throw new BadRequestException('Payment details do not match');
    if (payment.status !== 'captured' || payment.amount_refunded)
      throw new ConflictException('Deposit has not been captured in full');
    const now = new Date();
    const scope = { _id: visit._id, razorpayOrderId: payment.order_id };
    const confirmed = await this.visits
      .findOneAndUpdate(
        { ...scope, ...pending, holdExpiresAt: { $gt: now } },
        {
          $set: {
            status: 'confirmed',
            paymentStatus: 'paid',
            razorpayPaymentId: payment.id,
          },
          $unset: { holdExpiresAt: 1, reconcileAt: 1 },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (confirmed) {
      await this.notifications.send(confirmed, 'booked');
      return confirmed;
    }
    // A late capture must never resurrect an expired or cancelled reservation.
    const late = await this.visits
      .findOneAndUpdate(
        {
          ...scope,
          $or: [released, { ...pending, holdExpiresAt: { $lte: now } }],
        },
        {
          $set: {
            status: 'cancelled',
            paymentStatus: 'refund_pending',
            razorpayPaymentId: payment.id,
            reconcileAt: later(),
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (late) {
      await this.refund(late);
      return late;
    }
    const duplicate = await this.visits
      .findOne({ ...scope, razorpayPaymentId: payment.id })
      .exec();
    if (!duplicate) throw new ConflictException('Payment state changed');
    return duplicate;
  }

  async refund(visit: AppointmentDocument) {
    if (visit.paymentStatus !== 'refund_pending' || !visit.razorpayPaymentId)
      return;
    const amount = Math.round(visit.depositAmount * 100);
    try {
      const refund = visit.razorpayRefundId
        ? await this.provider.refund(visit.razorpayRefundId)
        : await this.provider.refundPayment(
            visit.razorpayPaymentId,
            'deskflow-' + visit._id.toString(),
            amount,
          );
      if (
        !refund.id ||
        refund.payment_id !== visit.razorpayPaymentId ||
        refund.amount !== amount
      )
        throw new Error('Mismatched refund');
      const state =
        refund.status === 'processed'
          ? 'refunded'
          : refund.status === 'failed'
            ? 'refund_failed'
            : 'refund_pending';
      if (state === 'refund_failed')
        this.logger.error(
          'Provider refund failed for appointment ' + visit._id.toString(),
        );
      await this.visits
        .updateOne(
          { _id: visit._id, paymentStatus: 'refund_pending' },
          {
            $set: {
              razorpayRefundId: refund.id,
              paymentStatus: state,
              ...(state === 'refund_pending'
                ? { reconcileAt: later(300000) }
                : {}),
            },
            ...(state === 'refund_pending'
              ? {}
              : { $unset: { reconcileAt: 1 } }),
          },
        )
        .exec();
      visit.paymentStatus = state;
    } catch {
      this.logger.warn(
        'Refund reconciliation required for appointment ' +
          visit._id.toString(),
      );
    }
  }

  onModuleInit() {
    if (this.config.get('NODE_ENV') === 'test') return;
    this.timer = setInterval(() => void this.reconcile(), 30000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async reconcile() {
    if (this.running) return;
    this.running = true;
    try {
      const now = new Date();
      // Pre-upgrade pending orders receive one grace period to reconcile.
      await this.visits
        .updateMany(
          { ...pending, holdExpiresAt: { $exists: false } },
          { $set: { holdExpiresAt: later(600000), reconcileAt: now } },
        )
        .exec();
      await this.visits
        .updateMany(
          { ...pending, holdExpiresAt: { $lte: now } },
          { $set: released },
        )
        .exec();
      for (let i = 0; i < 25; i++) {
        const visit = await this.visits
          .findOneAndUpdate(
            {
              reconcileAt: { $lte: now },
              paymentStatus: { $in: ['pending', 'expired', 'refund_pending'] },
            },
            { $set: { reconcileAt: later(120000) } },
            { sort: { reconcileAt: 1 }, returnDocument: 'after' },
          )
          .exec();
        if (!visit) break;
        try {
          if (visit.paymentStatus === 'refund_pending') {
            await this.refund(visit);
            continue;
          }
          const payments = visit.razorpayOrderId
            ? await this.provider.paymentsForOrder(visit.razorpayOrderId)
            : [];
          const payment = payments.find((p) => p.status === 'captured');
          if (payment) await this.capture(visit, payment);
          else if (visit.paymentStatus === 'expired') {
            // Keep checking released orders for delayed captures even if a webhook is lost.
            const retry =
              visit.razorpayOrderId &&
              visit.holdExpiresAt &&
              now.getTime() - visit.holdExpiresAt.getTime() < 86400000;
            await this.visits
              .updateOne(
                { _id: visit._id, paymentStatus: 'expired' },
                retry
                  ? { $set: { reconcileAt: later(3600000) } }
                  : { $unset: { reconcileAt: 1 } },
              )
              .exec();
          }
        } catch {
          this.logger.warn(
            'Payment reconciliation deferred for appointment ' +
              visit._id.toString(),
          );
        }
      }
    } catch {
      this.logger.error('Payment reconciliation failed');
    } finally {
      this.running = false;
    }
  }
}
