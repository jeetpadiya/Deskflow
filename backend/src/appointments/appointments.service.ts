import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AutomationService } from '../automation/automation.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { ServicesService } from '../services/services.service.js';
import { StaffService } from '../staff/staff.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { UpsertCalendarBlockDto } from './dto/upsert-calendar-block.dto.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import {
  Appointment,
  AppointmentDocument,
  AppointmentStatus,
} from './schemas/appointment.schema.js';
import {
  CalendarBlock,
  CalendarBlockDocument,
} from './schemas/calendar-block.schema.js';

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectModel(Appointment.name)
    private readonly appointmentModel: Model<AppointmentDocument>,
    @InjectModel(CalendarBlock.name)
    private readonly calendarBlockModel: Model<CalendarBlockDocument>,
    private readonly businessesService: BusinessesService,
    private readonly servicesService: ServicesService,
    private readonly staffService: StaffService,
    private readonly paymentsService: PaymentsService,
    private readonly automationService: AutomationService,
    private readonly configService: ConfigService,
  ) {}

  async create(dto: CreateAppointmentDto): Promise<
    | AppointmentDocument
    | {
        appointment: AppointmentDocument;
        paymentRequired: true;
        manageToken: string;
        razorpay: {
          keyId: string;
          orderId: string;
          amount: number;
          currency: string;
          businessName: string;
          serviceName: string;
        };
      }
  > {
    const [business, service] = await Promise.all([
      this.businessesService.findById(dto.businessId),
      this.servicesService.findById(dto.serviceId),
    ]);

    if (service.businessId.toString() !== business._id.toString()) {
      throw new BadRequestException(
        'Service does not belong to the specified business',
      );
    }

    const startTime = new Date(dto.startTime);
    if (Number.isNaN(startTime.getTime())) {
      throw new BadRequestException('Invalid startTime');
    }
    if (startTime.getTime() < Date.now() - 60_000) {
      throw new BadRequestException('Cannot book a time slot in the past');
    }

    const totalMinutes = service.durationMinutes + (service.bufferMinutes ?? 0);
    const endTime = new Date(startTime.getTime() + totalMinutes * 60_000);

    let assignedStaffId: string | undefined = dto.staffId;
    let assignedStaffName: string | undefined;

    if (assignedStaffId) {
      const staff = await this.staffService.findById(assignedStaffId);
      if (staff.businessId.toString() !== business._id.toString()) {
        throw new BadRequestException(
          'Staff member does not belong to the specified business',
        );
      }
      if (
        staff.serviceIds.length > 0 &&
        !staff.serviceIds.some((id) => id.toString() === dto.serviceId)
      ) {
        throw new BadRequestException(
          `${staff.name} is not assigned to the selected service`,
        );
      }
      assignedStaffName = staff.name;

      const [conflict, externalBlock] = await Promise.all([
        this.appointmentModel
          .findOne({
            businessId: dto.businessId,
            staffId: assignedStaffId,
            status: { $ne: 'cancelled' },
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
          })
          .exec(),
        this.calendarBlockModel
          .findOne({
            businessId: dto.businessId,
            $or: [{ staffId: assignedStaffId }, { staffId: { $exists: false } }, { staffId: null }],
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
          })
          .exec(),
      ]);

      if (conflict || externalBlock) {
        throw new ConflictException(
          `${staff.name} is unavailable for that time slot`,
        );
      }
    } else {
      const eligibleStaff = await this.staffService.findEligibleForService(
        dto.businessId,
        dto.serviceId,
      );

      if (eligibleStaff.length > 0) {
        const overlapping = await this.appointmentModel
          .find({
            businessId: dto.businessId,
            status: { $ne: 'cancelled' },
            startTime: { $lt: endTime },
            endTime: { $gt: startTime },
          })
          .exec();

        const busyStaffIds = new Set(
          overlapping
            .map((a) => a.staffId?.toString())
            .filter((id): id is string => Boolean(id)),
        );

        const freeStaff = eligibleStaff.find(
          (member) => !busyStaffIds.has(member._id.toString()),
        );
        if (!freeStaff) {
          throw new ConflictException(
            'No specialists are available for that time slot',
          );
        }
        assignedStaffId = freeStaff._id.toString();
        assignedStaffName = freeStaff.name;
      } else {
        const [conflict, externalBlock] = await Promise.all([
          this.appointmentModel
            .findOne({
              businessId: dto.businessId,
              status: { $ne: 'cancelled' },
              startTime: { $lt: endTime },
              endTime: { $gt: startTime },
            })
            .exec(),
          this.calendarBlockModel
            .findOne({
              businessId: dto.businessId,
              startTime: { $lt: endTime },
              endTime: { $gt: startTime },
            })
            .exec(),
        ]);

        if (conflict || externalBlock) {
          throw new ConflictException('Selected time slot is unavailable');
        }
      }
    }

    const manageToken = randomBytes(24).toString('hex');
    const frontendBase =
      this.configService.get<string>('FRONTEND_URL') ??
      'http://localhost:3000';
    const manageUrl = `${frontendBase}/manage/${manageToken}`;

    const depositAmount = service.depositAmount ?? 0;
    const requiresDeposit = depositAmount > 0;

    const appointment = await this.appointmentModel.create({
      businessId: dto.businessId,
      serviceId: dto.serviceId,
      staffId: assignedStaffId,
      customerName: dto.customerName,
      customerEmail: dto.customerEmail,
      customerPhone: dto.customerPhone,
      notes: dto.notes,
      startTime,
      endTime,
      status: requiresDeposit ? 'pending' : 'confirmed',
      paymentStatus: requiresDeposit ? 'pending' : 'none',
      depositAmount,
      manageToken,
    });

    if (requiresDeposit) {
      const order = await this.paymentsService.createOrder(
        depositAmount,
        appointment._id.toString(),
      );
      appointment.razorpayOrderId = order.id;
      await appointment.save();

      return {
        appointment,
        paymentRequired: true,
        manageToken,
        razorpay: {
          keyId: this.paymentsService.getKeyId(),
          orderId: order.id,
          amount: order.amount,
          currency: order.currency,
          businessName: business.name,
          serviceName: service.name,
        },
      };
    }

    const confirmedEmail = this.renderEmailTemplate(business, 'confirmed', {
      customerName: appointment.customerName,
      serviceName: service.name,
      businessName: business.name,
      startTime: appointment.startTime.toISOString(),
      manageUrl,
    });

    await this.automationService.dispatchEvent(business, 'appointment.booked', {
      appointmentId: appointment._id.toString(),
      serviceId: service._id.toString(),
      serviceName: service.name,
      staffId: assignedStaffId,
      staffName: assignedStaffName,
      customerName: appointment.customerName,
      customerEmail: appointment.customerEmail,
      customerPhone: appointment.customerPhone,
      startTime: appointment.startTime.toISOString(),
      endTime: appointment.endTime.toISOString(),
      status: appointment.status,
      manageToken,
      manageUrl,
      ...confirmedEmail,
    });

    return appointment;
  }

  async verifyPayment(dto: VerifyPaymentDto): Promise<AppointmentDocument> {
    const appointment = await this.appointmentModel
      .findById(dto.appointmentId)
      .exec();
    if (!appointment) {
      throw new NotFoundException('Appointment not found');
    }

    if (appointment.razorpayOrderId !== dto.razorpayOrderId) {
      throw new BadRequestException('Order ID does not match appointment');
    }

    const valid = this.paymentsService.verifyPaymentSignature({
      orderId: dto.razorpayOrderId,
      paymentId: dto.razorpayPaymentId,
      signature: dto.razorpaySignature,
    });
    if (!valid) {
      throw new BadRequestException('Invalid Razorpay payment signature');
    }

    appointment.status = 'confirmed';
    appointment.paymentStatus = 'paid';
    appointment.razorpayPaymentId = dto.razorpayPaymentId;
    await appointment.save();

    const [business, service] = await Promise.all([
      this.businessesService.findById(appointment.businessId.toString()),
      this.servicesService.findById(appointment.serviceId.toString()),
    ]);

    const frontendBase =
      this.configService.get<string>('FRONTEND_URL') ??
      'http://localhost:3000';
    const manageUrl = appointment.manageToken
      ? `${frontendBase}/manage/${appointment.manageToken}`
      : undefined;

    const paidEmail = this.renderEmailTemplate(business, 'confirmed', {
      customerName: appointment.customerName,
      serviceName: service.name,
      businessName: business.name,
      startTime: appointment.startTime.toISOString(),
      manageUrl: manageUrl ?? '',
    });

    await this.automationService.dispatchEvent(business, 'appointment.booked', {
      appointmentId: appointment._id.toString(),
      serviceId: service._id.toString(),
      serviceName: service.name,
      staffId: appointment.staffId?.toString(),
      customerName: appointment.customerName,
      customerEmail: appointment.customerEmail,
      customerPhone: appointment.customerPhone,
      startTime: appointment.startTime.toISOString(),
      endTime: appointment.endTime.toISOString(),
      status: appointment.status,
      paymentStatus: appointment.paymentStatus,
      depositAmount: appointment.depositAmount,
      manageToken: appointment.manageToken,
      manageUrl,
      ...paidEmail,
    });

    return appointment;
  }

  async findByBusiness(
    businessId: string,
    status?: AppointmentStatus,
    staffId?: string,
  ): Promise<AppointmentDocument[]> {
    const filter: Record<string, unknown> = { businessId };
    if (status) {
      filter.status = status;
    }
    if (staffId) {
      filter.staffId = staffId;
    }
    return this.appointmentModel
      .find(filter)
      .populate('serviceId', 'name durationMinutes price')
      .populate('staffId', 'name roleTitle')
      .sort({ startTime: 1 })
      .exec();
  }

  async getAvailableSlots(
    businessId: string,
    serviceId: string,
    dateStr: string,
    staffId?: string,
  ): Promise<{ startTime: string; endTime: string }[]> {
    const [business, service, eligibleStaff] = await Promise.all([
      this.businessesService.findById(businessId),
      this.servicesService.findById(serviceId),
      this.staffService.findEligibleForService(businessId, serviceId),
    ]);

    const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
    if (Number.isNaN(dayStart.getTime())) {
      throw new BadRequestException('Invalid date format; expected YYYY-MM-DD');
    }

    const dayOfWeek = dayStart.getUTCDay();
    const hours = business.workingHours.find((w) => w.dayOfWeek === dayOfWeek);
    if (!hours || hours.isClosed) {
      return [];
    }

    const [openHour, openMin] = hours.openTime.split(':').map(Number);
    const [closeHour, closeMin] = hours.closeTime.split(':').map(Number);

    const windowStart = new Date(dayStart);
    windowStart.setUTCHours(openHour, openMin, 0, 0);

    const windowEnd = new Date(dayStart);
    windowEnd.setUTCHours(closeHour, closeMin, 0, 0);

    const existingFilter: Record<string, unknown> = {
      businessId,
      status: { $ne: 'cancelled' },
      startTime: { $lt: windowEnd },
      endTime: { $gt: windowStart },
    };
    if (staffId) {
      existingFilter.staffId = staffId;
    }

    const [existing, externalBlocks] = await Promise.all([
      this.appointmentModel.find(existingFilter).exec(),
      this.calendarBlockModel
        .find({
          businessId,
          startTime: { $lt: windowEnd },
          endTime: { $gt: windowStart },
          ...(staffId
            ? {
                $or: [
                  { staffId },
                  { staffId: { $exists: false } },
                  { staffId: null },
                ],
              }
            : {}),
        })
        .exec(),
    ]);

    const stepMs =
      (service.durationMinutes + (service.bufferMinutes ?? 0)) * 60_000;
    const serviceMs = service.durationMinutes * 60_000;
    const slots: { startTime: string; endTime: string }[] = [];

    const nowMs = Date.now();

    for (
      let cursor = windowStart.getTime();
      cursor + serviceMs <= windowEnd.getTime();
      cursor += stepMs
    ) {
      if (cursor <= nowMs) {
        continue;
      }
      const slotStart = new Date(cursor);
      const slotEnd = new Date(cursor + stepMs);
      const blockedByCalendar = externalBlocks.some(
        (block) => slotStart < block.endTime && slotEnd > block.startTime,
      );
      if (blockedByCalendar && (staffId || eligibleStaff.length === 0)) {
        continue;
      }

      const overlapping = existing.filter(
        (appt) => slotStart < appt.endTime && slotEnd > appt.startTime,
      );

      let isSlotAvailable = false;
      if (staffId || eligibleStaff.length === 0) {
        isSlotAvailable = overlapping.length === 0;
      } else {
        const busyStaffIds = new Set(
          overlapping
            .map((a) => a.staffId?.toString())
            .filter((id): id is string => Boolean(id)),
        );
        const blockedAllStaff = externalBlocks.some(
          (block) =>
            !block.staffId &&
            slotStart < block.endTime &&
            slotEnd > block.startTime,
        );
        isSlotAvailable =
          !blockedAllStaff &&
          eligibleStaff.some(
            (member) => !busyStaffIds.has(member._id.toString()),
          );
      }

      if (isSlotAvailable) {
        slots.push({
          startTime: slotStart.toISOString(),
          endTime: new Date(cursor + serviceMs).toISOString(),
        });
      }
    }

    return slots;
  }

  async updateStatus(
    id: string,
    status: AppointmentStatus,
  ): Promise<AppointmentDocument> {
    const appointment = await this.appointmentModel
      .findByIdAndUpdate(id, { $set: { status } }, { new: true })
      .exec();

    if (!appointment) {
      throw new NotFoundException(`Appointment ${id} not found`);
    }

    const [business, service] = await Promise.all([
      this.businessesService.findById(appointment.businessId.toString()),
      this.servicesService.findById(appointment.serviceId.toString()),
    ]);

    const frontendBase =
      this.configService.get<string>('FRONTEND_URL') ??
      'http://localhost:3000';
    const manageUrl = appointment.manageToken
      ? `${frontendBase}/manage/${appointment.manageToken}`
      : '';

    const renderedEmail = this.renderEmailTemplate(business, appointment.status, {
      customerName: appointment.customerName,
      serviceName: service.name,
      businessName: business.name,
      startTime: appointment.startTime.toISOString(),
      manageUrl,
    });

    await this.automationService.dispatchEvent(
      business,
      'appointment.status_changed',
      {
        appointmentId: appointment._id.toString(),
        serviceName: service.name,
        customerName: appointment.customerName,
        customerEmail: appointment.customerEmail,
        customerPhone: appointment.customerPhone,
        startTime: appointment.startTime.toISOString(),
        status: appointment.status,
        manageUrl,
        ...renderedEmail,
      },
    );

    return appointment;
  }

  async findByManageToken(token: string): Promise<AppointmentDocument> {
    const appointment = await this.appointmentModel
      .findOne({ manageToken: token })
      .populate('businessId', 'name slug timezone cancellationWindowHours')
      .populate('serviceId', 'name durationMinutes bufferMinutes price')
      .populate('staffId', 'name roleTitle')
      .exec();

    if (!appointment) {
      throw new NotFoundException('Booking management link not found');
    }

    return appointment;
  }

  async rescheduleByToken(
    token: string,
    newStartTimeStr: string,
  ): Promise<AppointmentDocument> {
    const appointment = await this.appointmentModel
      .findOne({ manageToken: token })
      .exec();
    if (!appointment) {
      throw new NotFoundException('Booking management link not found');
    }
    if (
      appointment.status === 'cancelled' ||
      appointment.status === 'completed'
    ) {
      throw new BadRequestException(
        `Cannot reschedule a ${appointment.status} appointment`,
      );
    }

    const newStartTime = new Date(newStartTimeStr);
    if (
      Number.isNaN(newStartTime.getTime()) ||
      newStartTime.getTime() < Date.now() - 60_000
    ) {
      throw new BadRequestException('Selected time slot must be in the future');
    }

    const business = await this.businessesService.findById(
      appointment.businessId.toString(),
    );
    const windowHours = business.cancellationWindowHours ?? 12;
    const hoursUntilVisit =
      (appointment.startTime.getTime() - Date.now()) / 3_600_000;
    if (windowHours > 0 && hoursUntilVisit < windowHours) {
      throw new BadRequestException(
        `Rescheduling requires at least ${windowHours} hours notice before the appointment`,
      );
    }

    const service = await this.servicesService.findById(
      appointment.serviceId.toString(),
    );
    const totalMinutes = service.durationMinutes + (service.bufferMinutes ?? 0);
    const newEndTime = new Date(newStartTime.getTime() + totalMinutes * 60_000);

    const conflictFilter: Record<string, unknown> = {
      _id: { $ne: appointment._id },
      businessId: appointment.businessId,
      status: { $ne: 'cancelled' },
      startTime: { $lt: newEndTime },
      endTime: { $gt: newStartTime },
    };
    if (appointment.staffId) {
      conflictFilter.staffId = appointment.staffId;
    }

    const conflict = await this.appointmentModel.findOne(conflictFilter).exec();
    if (conflict) {
      throw new ConflictException('Selected time slot is already booked');
    }

    appointment.startTime = newStartTime;
    appointment.endTime = newEndTime;
    appointment.status = 'confirmed';
    await appointment.save();

    await this.automationService.dispatchEvent(
      business,
      'appointment.status_changed',
      {
        appointmentId: appointment._id.toString(),
        customerName: appointment.customerName,
        customerEmail: appointment.customerEmail,
        customerPhone: appointment.customerPhone,
        startTime: appointment.startTime.toISOString(),
        status: 'rescheduled',
      },
    );

    return this.findByManageToken(token);
  }

  async cancelByToken(token: string): Promise<AppointmentDocument> {
    const appointment = await this.appointmentModel
      .findOne({ manageToken: token })
      .exec();
    if (!appointment) {
      throw new NotFoundException('Booking management link not found');
    }
    if (appointment.status === 'cancelled') {
      return this.findByManageToken(token);
    }

    const business = await this.businessesService.findById(
      appointment.businessId.toString(),
    );
    const windowHours = business.cancellationWindowHours ?? 12;
    const hoursUntilVisit =
      (appointment.startTime.getTime() - Date.now()) / 3_600_000;
    const eligibleForRefund =
      windowHours === 0 || hoursUntilVisit >= windowHours;

    if (
      eligibleForRefund &&
      appointment.paymentStatus === 'paid' &&
      appointment.razorpayPaymentId
    ) {
      await this.paymentsService.refundPayment(appointment.razorpayPaymentId);
      appointment.paymentStatus = 'refunded';
    }

    appointment.status = 'cancelled';
    await appointment.save();

    const cancelService = await this.servicesService.findById(
      appointment.serviceId.toString(),
    );
    const cancelEmail = this.renderEmailTemplate(business, 'cancelled', {
      customerName: appointment.customerName,
      serviceName: cancelService.name,
      businessName: business.name,
      startTime: appointment.startTime.toISOString(),
      manageUrl: '',
    });

    await this.automationService.dispatchEvent(
      business,
      'appointment.status_changed',
      {
        appointmentId: appointment._id.toString(),
        serviceName: cancelService.name,
        customerName: appointment.customerName,
        customerEmail: appointment.customerEmail,
        customerPhone: appointment.customerPhone,
        startTime: appointment.startTime.toISOString(),
        status: 'cancelled',
        ...cancelEmail,
      },
    );

    return this.findByManageToken(token);
  }

  async upsertExternalBlock(
    dto: UpsertCalendarBlockDto,
  ): Promise<CalendarBlockDocument> {
    await this.businessesService.findById(dto.businessId);
    return this.calendarBlockModel
      .findOneAndUpdate(
        {
          businessId: dto.businessId,
          externalEventId: dto.externalEventId,
        },
        {
          $set: {
            staffId: dto.staffId,
            title: dto.title ?? 'External calendar event',
            startTime: new Date(dto.startTime),
            endTime: new Date(dto.endTime),
          },
        },
        { upsert: true, new: true },
      )
      .exec();
  }

  async removeExternalBlock(
    businessId: string,
    externalEventId: string,
  ): Promise<{ deleted: boolean }> {
    const res = await this.calendarBlockModel
      .deleteOne({ businessId, externalEventId })
      .exec();
    return { deleted: res.deletedCount > 0 };
  }

  private renderEmailTemplate(
    business: Awaited<ReturnType<BusinessesService['findById']>>,
    status: AppointmentStatus,
    vars: {
      customerName: string;
      serviceName: string;
      businessName: string;
      startTime: string;
      manageUrl: string;
    },
  ): { emailSubject: string; emailBody: string; emailHtml: string } {
    const defaults: Record<
      'confirmed' | 'completed' | 'cancelled' | 'no_show',
      { subject: string; body: string }
    > = {
      confirmed: {
        subject: 'Appointment confirmed: {{serviceName}}',
        body: 'Hi {{customerName}}, your {{serviceName}} with {{businessName}} is confirmed for {{startTime}}. Manage your booking: {{manageUrl}}',
      },
      completed: {
        subject: 'Thanks for visiting {{businessName}}',
        body: 'Hi {{customerName}}, thank you for completing your {{serviceName}} with {{businessName}}. We appreciate your visit.',
      },
      cancelled: {
        subject: 'Appointment cancelled: {{serviceName}}',
        body: 'Hi {{customerName}}, your {{serviceName}} scheduled for {{startTime}} with {{businessName}} has been cancelled.',
      },
      no_show: {
        subject: 'We missed you at {{businessName}}',
        body: 'Hi {{customerName}}, we missed you for your {{serviceName}} at {{startTime}}. You can book a new time anytime.',
      },
    };

    const key: 'confirmed' | 'completed' | 'cancelled' | 'no_show' =
      status === 'pending' ? 'confirmed' : status;
    const saved = business.emailTemplates?.[key];
    const tpl = {
      subject: saved?.subject || defaults[key].subject,
      body: saved?.body || defaults[key].body,
    };

    const replaceVars = (text: string) =>
      text
        .replaceAll('{{customerName}}', vars.customerName)
        .replaceAll('{{serviceName}}', vars.serviceName)
        .replaceAll('{{businessName}}', vars.businessName)
        .replaceAll('{{startTime}}', vars.startTime)
        .replaceAll('{{manageUrl}}', vars.manageUrl);

    const emailSubject = replaceVars(tpl.subject);
    const emailBody = replaceVars(tpl.body);
    const emailHtml = `<p>${emailBody.replace(/\n/g, '<br/>')}</p>`;

    return { emailSubject, emailBody, emailHtml };
  }
}
