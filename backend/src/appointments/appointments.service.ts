import type { TimelinePage } from '../common/timeline-page.js';
import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  objectId,
  ownedResource,
  requireBusiness,
  type TenantUser,
  referenceFilter,
} from '../auth/tenant-access.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { AppointmentNotifications } from './appointment-notifications.service.js';
import { DepositsService } from './deposits.service.js';
import type { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import {
  Appointment,
  type AppointmentDocument,
  type AppointmentStatus,
} from './schemas/appointment.schema.js';
import { SchedulingService } from './scheduling.service.js';

const dashboardFields =
  'businessId serviceId staffId customerName customerEmail customerPhone startTime endTime status paymentStatus depositAmount notes createdAt';

export function transition(
  visit: Pick<
    Appointment,
    | 'status'
    | 'paymentStatus'
    | 'depositAmount'
    | 'razorpayPaymentId'
    | 'startTime'
  >,
  next: AppointmentStatus,
  windowHours: number,
  now: Date,
) {
  const paid = visit.paymentStatus === 'paid';
  const settled =
    paid || (visit.paymentStatus === 'none' && !visit.depositAmount);
  const remaining = visit.startTime.getTime() - now.getTime();
  if (visit.status === 'pending' && next === 'confirmed' && settled)
    return { status: next };
  if (
    visit.status === 'confirmed' &&
    settled &&
    (next === 'completed' || next === 'no_show') &&
    remaining <= 0
  )
    return { status: next };
  if (
    next === 'cancelled' &&
    (visit.status === 'confirmed' || visit.status === 'pending')
  ) {
    if (paid && remaining >= windowHours * 3600000) {
      if (!visit.razorpayPaymentId)
        throw new ConflictException('Payment ID required to refund this visit');
      return {
        status: next,
        paymentStatus: 'refund_pending',
        reconcileAt: new Date(now.getTime() + 60000),
      };
    }
    return {
      status: next,
      ...(visit.paymentStatus === 'pending'
        ? { paymentStatus: 'expired', holdExpiresAt: now, reconcileAt: now }
        : {}),
    };
  }
  throw new ConflictException(
    'This appointment cannot move to the requested status',
  );
}

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectModel(Appointment.name)
    private readonly visits: Model<AppointmentDocument>,
    private readonly businesses: BusinessesService,
    private readonly scheduling: SchedulingService,
    private readonly deposits: DepositsService,
    private readonly notifications: AppointmentNotifications,
  ) {}

  async create(dto: CreateAppointmentDto) {
    const manageToken = randomBytes(24).toString('hex');
    const { visit, staffName, businessName, serviceName } =
      await this.scheduling.reserve(dto, undefined, async (slot, session) => {
        const depositAmount = slot.service.depositAmount ?? 0;
        const [visit] = await this.visits.create(
          [
            {
              businessId: slot.business._id.toString(),
              serviceId: slot.service._id.toString(),
              staffId: slot.staffId,
              customerName: dto.customerName.trim(),
              customerEmail: dto.customerEmail,
              customerPhone: dto.customerPhone.trim(),
              notes: dto.notes,
              startTime: slot.startTime,
              endTime: slot.endTime,
              status: depositAmount ? 'pending' : 'confirmed',
              paymentStatus: depositAmount ? 'pending' : 'none',
              depositAmount,
              manageToken,
              holdExpiresAt: depositAmount
                ? this.deposits.expiresAt(slot.startTime)
                : undefined,
            },
          ],
          { session },
        );
        return {
          visit,
          staffName: slot.staffName,
          businessName: slot.business.name,
          serviceName: slot.service.name,
        };
      });
    const receipt = {
      _id: visit._id,
      startTime: visit.startTime,
      status: visit.status,
      paymentStatus: visit.paymentStatus,
    };
    if (visit.depositAmount) {
      const order = await this.deposits.checkout(visit);
      return {
        appointment: receipt,
        paymentRequired: true,
        holdExpiresAt: visit.holdExpiresAt,
        manageToken,
        razorpay: { ...order, businessName, serviceName },
      };
    }
    await this.notifications.send(visit, 'booked', staffName);
    return { ...receipt, manageToken };
  }

  async findByBusiness(
    user: TenantUser,
    businessId: string,
    page: TimelinePage,
  ) {
    const filter = {
      businessId: referenceFilter(requireBusiness(user, businessId)),
      ...(user.role === 'staff'
        ? { staffId: referenceFilter(user.staffId) }
        : {}),
      ...page.filter,
    };
    return this.visits
      .find(filter)
      .select(dashboardFields)
      .populate({
        path: 'serviceId',
        select: 'name durationMinutes price',
        match: { businessId: filter.businessId },
      })
      .populate({
        path: 'staffId',
        select: 'name roleTitle',
        match: { businessId: filter.businessId },
      })
      .sort(page.sort)
      .limit(page.limit + 1)
      .exec();
  }

  async updateStatus(user: TenantUser, id: string, status: AppointmentStatus) {
    const scope =
      user.role === 'staff'
        ? {
            _id: objectId(id),
            businessId: referenceFilter(user.businessId),
            staffId: referenceFilter(user.staffId),
          }
        : ownedResource(user, id);
    const visit = await this.changeStatus(scope, status);
    return this.visits
      .findOne({ ...scope, _id: visit._id })
      .select(dashboardFields)
      .populate({
        path: 'serviceId',
        select: 'name durationMinutes price',
        match: { businessId: referenceFilter(visit.businessId.toString()) },
      })
      .populate({
        path: 'staffId',
        select: 'name roleTitle',
        match: { businessId: referenceFilter(visit.businessId.toString()) },
      })
      .exec();
  }

  private async changeStatus(
    scope: Record<string, unknown>,
    status: AppointmentStatus,
  ) {
    const visit = await this.visits.findOne(scope).exec();
    if (!visit) throw new NotFoundException('Appointment not found');
    if (visit.status === status) return visit;
    if (scope.manageToken && visit.startTime.getTime() <= Date.now())
      throw new ConflictException('This visit has already started');
    const business = await this.businesses.findById(
      visit.businessId.toString(),
    );
    const changes = transition(
      visit,
      status,
      business.cancellationWindowHours ?? 12,
      new Date(),
    );
    const updated = await this.visits
      .findOneAndUpdate(
        {
          ...scope,
          _id: visit._id,
          status: visit.status,
          paymentStatus: visit.paymentStatus,
          startTime: visit.startTime,
        },
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!updated)
      throw new ConflictException(
        'Appointment changed. Refresh and try again.',
      );
    if (updated.paymentStatus === 'refund_pending')
      await this.deposits.refund(updated);
    await this.notifications.send(updated, 'status');
    return updated;
  }

  async findByManageToken(token: string) {
    const visit = await this.visits
      .findOne({ manageToken: token })
      .select(
        'businessId serviceId staffId customerName customerEmail startTime endTime status paymentStatus depositAmount holdExpiresAt',
      )
      .exec();
    if (!visit)
      throw new NotFoundException('Booking management link not found');
    const match = { businessId: referenceFilter(visit.businessId.toString()) };
    return visit.populate([
      {
        path: 'businessId',
        select: 'name slug timezone cancellationWindowHours',
      },
      {
        path: 'serviceId',
        select: 'name durationMinutes bufferMinutes price',
        match,
      },
      { path: 'staffId', select: 'name roleTitle', match },
    ]);
  }

  async rescheduleByToken(token: string, startTime: string) {
    const visit = await this.visits.findOne({ manageToken: token }).exec();
    if (!visit)
      throw new NotFoundException('Booking management link not found');
    if (
      visit.status !== 'confirmed' ||
      !(
        visit.paymentStatus === 'paid' ||
        (!visit.depositAmount && visit.paymentStatus === 'none')
      )
    )
      throw new ConflictException(
        'Only confirmed, settled visits can be rescheduled',
      );
    const updated = await this.scheduling.reserve(
      {
        businessId: visit.businessId.toString(),
        serviceId: visit.serviceId.toString(),
        staffId: visit.staffId?.toString(),
        startTime,
      },
      visit._id.toString(),
      async (slot, session) => {
        const remaining = visit.startTime.getTime() - Date.now();
        if (
          remaining <= 0 ||
          remaining < (slot.business.cancellationWindowHours ?? 12) * 3600000
        )
          throw new BadRequestException('The rescheduling window has closed');
        const moved = await this.visits
          .findOneAndUpdate(
            {
              _id: visit._id,
              manageToken: token,
              status: 'confirmed',
              paymentStatus: visit.paymentStatus,
              startTime: visit.startTime,
            },
            {
              $set: {
                startTime: slot.startTime,
                endTime: slot.endTime,
                staffId: slot.staffId,
              },
            },
            { returnDocument: 'after', session },
          )
          .exec();
        if (!moved) throw new ConflictException('Appointment has changed');
        return moved;
      },
    );
    await this.notifications.send(updated, 'rescheduled');
    return this.findByManageToken(token);
  }

  async cancelByToken(token: string) {
    await this.changeStatus({ manageToken: token }, 'cancelled');
    return this.findByManageToken(token);
  }
}
