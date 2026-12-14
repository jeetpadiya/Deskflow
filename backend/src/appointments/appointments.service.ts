import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AutomationService } from '../automation/automation.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { ServicesService } from '../services/services.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import {
  Appointment,
  AppointmentDocument,
  AppointmentStatus,
} from './schemas/appointment.schema.js';

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectModel(Appointment.name)
    private readonly appointmentModel: Model<AppointmentDocument>,
    private readonly businessesService: BusinessesService,
    private readonly servicesService: ServicesService,
    private readonly automationService: AutomationService,
  ) {}

  async create(dto: CreateAppointmentDto): Promise<AppointmentDocument> {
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
    const totalMinutes = service.durationMinutes + (service.bufferMinutes ?? 0);
    const endTime = new Date(startTime.getTime() + totalMinutes * 60_000);

    const conflict = await this.appointmentModel
      .findOne({
        businessId: dto.businessId,
        status: { $ne: 'cancelled' },
        startTime: { $lt: endTime },
        endTime: { $gt: startTime },
      })
      .exec();

    if (conflict) {
      throw new ConflictException('Selected time slot is already booked');
    }

    const appointment = await this.appointmentModel.create({
      businessId: dto.businessId,
      serviceId: dto.serviceId,
      customerName: dto.customerName,
      customerEmail: dto.customerEmail,
      customerPhone: dto.customerPhone,
      notes: dto.notes,
      startTime,
      endTime,
      status: 'confirmed',
    });

    await this.automationService.dispatchEvent(business, 'appointment.booked', {
      appointmentId: appointment._id.toString(),
      serviceId: service._id.toString(),
      serviceName: service.name,
      customerName: appointment.customerName,
      customerEmail: appointment.customerEmail,
      customerPhone: appointment.customerPhone,
      startTime: appointment.startTime.toISOString(),
      endTime: appointment.endTime.toISOString(),
      status: appointment.status,
    });

    return appointment;
  }

  async findByBusiness(
    businessId: string,
    status?: AppointmentStatus,
  ): Promise<AppointmentDocument[]> {
    const filter: Record<string, unknown> = { businessId };
    if (status) {
      filter.status = status;
    }
    return this.appointmentModel.find(filter).sort({ startTime: 1 }).exec();
  }

  async getAvailableSlots(
    businessId: string,
    serviceId: string,
    dateStr: string,
  ): Promise<{ startTime: string; endTime: string }[]> {
    const [business, service] = await Promise.all([
      this.businessesService.findById(businessId),
      this.servicesService.findById(serviceId),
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

    const existing = await this.appointmentModel
      .find({
        businessId,
        status: { $ne: 'cancelled' },
        startTime: { $lt: windowEnd },
        endTime: { $gt: windowStart },
      })
      .exec();

    const stepMs =
      (service.durationMinutes + (service.bufferMinutes ?? 0)) * 60_000;
    const serviceMs = service.durationMinutes * 60_000;
    const slots: { startTime: string; endTime: string }[] = [];

    for (
      let cursor = windowStart.getTime();
      cursor + serviceMs <= windowEnd.getTime();
      cursor += stepMs
    ) {
      const slotStart = new Date(cursor);
      const slotEnd = new Date(cursor + stepMs);
      const overlaps = existing.some(
        (appt) => slotStart < appt.endTime && slotEnd > appt.startTime,
      );
      if (!overlaps) {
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

    const business = await this.businessesService.findById(
      appointment.businessId.toString(),
    );

    await this.automationService.dispatchEvent(
      business,
      'appointment.status_changed',
      {
        appointmentId: appointment._id.toString(),
        customerName: appointment.customerName,
        customerEmail: appointment.customerEmail,
        customerPhone: appointment.customerPhone,
        startTime: appointment.startTime.toISOString(),
        status: appointment.status,
      },
    );

    return appointment;
  }
}
