import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { type ClientSession, Model } from 'mongoose';
import { objectId, referenceFilter } from '../auth/tenant-access.js';
import type { Business } from '../businesses/schemas/business.schema.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { ServicesService } from '../services/services.service.js';
import { StaffService } from '../staff/staff.service.js';
import {
  Appointment,
  type AppointmentDocument,
} from './schemas/appointment.schema.js';
import { CalendarBlock } from './schemas/calendar-block.schema.js';
import type { UpsertCalendarBlockDto } from './dto/upsert-calendar-block.dto.js';

type Interval = Pick<Appointment, 'staffId' | 'startTime' | 'endTime'>;
type Candidate = { id?: string; name?: string };

export function workingWindow(business: Business, date: string) {
  const zone = business.timezone;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new BadRequestException('Invalid business date');
  const day = DateTime.fromISO(date, { zone });
  if (!day.isValid || day.toISODate() !== date) {
    throw new BadRequestException('Invalid business date or timezone');
  }
  const hours = business.workingHours.find(
    (h) => h.dayOfWeek === day.weekday % 7,
  );
  if (!hours || hours.isClosed) return null;
  const wall = (time: string) =>
    DateTime.fromISO(date + 'T' + time, { zone })
      .getPossibleOffsets()
      .map((dt) => dt.toMillis());
  const start = Math.min(...wall(hours.openTime));
  const end = Math.max(...wall(hours.closeTime));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
    return null;
  return { start, end };
}

export function freeStaff(
  candidates: Candidate[],
  busy: Interval[],
  start: number,
  end: number,
) {
  return candidates.find(
    (member) =>
      !busy.some(
        (item) =>
          (!member.id ||
            !item.staffId ||
            item.staffId.toString() === member.id) &&
          start < item.endTime.getTime() &&
          end > item.startTime.getTime(),
      ),
  );
}

@Injectable()
export class SchedulingService {
  constructor(
    @InjectModel(Appointment.name)
    private readonly visits: Model<AppointmentDocument>,
    @InjectModel(CalendarBlock.name)
    private readonly blocks: Model<CalendarBlock>,
    private readonly businesses: BusinessesService,
    private readonly services: ServicesService,
    private readonly staff: StaffService,
  ) {}

  async available(
    businessId: string,
    serviceId: string,
    date: string,
    staffId?: string,
  ) {
    const business = await this.businesses.findById(businessId);
    if (!business.isActive) throw new NotFoundException('Business not found');
    const { slots } = await this.slots(
      business,
      businessId,
      serviceId,
      date,
      staffId,
    );
    return slots.map(({ startTime, endTime }) => ({ startTime, endTime }));
  }

  async reserve<T>(
    input: {
      businessId: string;
      serviceId: string;
      staffId?: string;
      startTime: string;
    },
    excludeId: string | undefined,
    write: (
      reservation: {
        startTime: Date;
        endTime: Date;
        staffId?: string;
        staffName?: string;
        business: Awaited<ReturnType<BusinessesService['findById']>>;
        service: Awaited<ReturnType<ServicesService['findForBusiness']>>;
      },
      session: ClientSession,
    ) => Promise<T>,
  ) {
    const { businessId, serviceId, staffId } = input;
    return this.businesses.scheduleWrite(
      businessId,
      async (business, session) => {
        const start = DateTime.fromISO(input.startTime, {
          zone: business.timezone,
        });
        const date = start.toISODate();
        if (!date || start.toMillis() <= Date.now())
          throw new BadRequestException('Choose a future slot');
        const { slots, service } = await this.slots(
          business,
          businessId,
          serviceId,
          date,
          staffId,
          session,
          excludeId,
        );
        const slot = slots.find(
          (s) => s.startTime.getTime() === start.toMillis(),
        );
        if (!slot)
          throw new ConflictException('This slot is no longer available');
        return write(
          {
            business,
            service,
            startTime: slot.startTime,
            endTime: slot.busyUntil,
            staffId: slot.member.id,
            staffName: slot.member.name,
          },
          session,
        );
      },
    );
  }

  private async slots(
    business: Business,
    businessId: string,
    serviceId: string,
    date: string,
    staffId?: string,
    session?: ClientSession,
    excludeId?: string,
  ) {
    const service = await this.services.findForBusiness(
      serviceId,
      businessId,
      true,
      session,
    );
    const members = await this.staff.bookingStaff(businessId, session);
    const selected = staffId ? objectId(staffId) : undefined;
    const candidates: Candidate[] = members
      .filter(
        (member) =>
          member.isActive &&
          (!selected || selected === member._id.toString()) &&
          (!member.serviceIds.length ||
            member.serviceIds.some(
              (id) => id.toString() === service._id.toString(),
            )),
      )
      .map((m) => ({ id: m._id.toString(), name: m.name }));
    if (selected && !candidates.length)
      throw new NotFoundException(
        'Staff member not available for this service',
      );
    if (!members.length) candidates.push({});
    const window = workingWindow(business, date);
    const slots: {
      startTime: Date;
      endTime: Date;
      busyUntil: Date;
      member: Candidate;
    }[] = [];
    if (!window || !candidates.length) return { slots, service };
    const step =
      (service.durationMinutes + (service.bufferMinutes ?? 0)) * 60000;
    if (
      !Number.isFinite(step) ||
      step < 300000 ||
      !(service.durationMinutes >= 5)
    )
      throw new BadRequestException('Invalid service duration');
    const overlap = {
      businessId: referenceFilter(businessId),
      startTime: { $lt: new Date(window.end) },
      endTime: { $gt: new Date(window.start) },
    };
    const options = session ? { session } : undefined;
    const fields = 'startTime endTime staffId';
    const now = new Date();
    // Expire in the reserving transaction. A concurrent capture must conflict or see a released hold.
    if (session)
      await this.visits
        .updateMany(
          {
            ...overlap,
            status: 'pending',
            paymentStatus: 'pending',
            holdExpiresAt: { $lte: now },
          },
          { $set: { status: 'cancelled', paymentStatus: 'expired' } },
          options,
        )
        .exec();
    const visits = await this.visits
      .find(
        {
          ...overlap,
          ...(excludeId ? { _id: { $ne: excludeId } } : {}),
          status: { $ne: 'cancelled' },
          $nor: [
            {
              status: 'pending',
              paymentStatus: 'pending',
              holdExpiresAt: { $lte: now },
            },
          ],
        },
        fields,
        options,
      )
      .lean()
      .exec();
    const blocks = await this.blocks
      .find(overlap, fields, options)
      .lean()
      .exec();
    const busy = [...visits, ...blocks];
    for (let t = window.start; t + step <= window.end; t += step) {
      if (t <= now.getTime()) continue;
      const member = freeStaff(candidates, busy, t, t + step);
      if (member)
        slots.push({
          startTime: new Date(t),
          endTime: new Date(t + service.durationMinutes * 60000),
          busyUntil: new Date(t + step),
          member,
        });
    }
    return { slots, service };
  }

  async upsertExternalBlock(dto: UpsertCalendarBlockDto) {
    const startTime = new Date(dto.startTime),
      endTime = new Date(dto.endTime);
    if (!(endTime > startTime))
      throw new BadRequestException('Block must end after it starts');
    if (dto.staffId)
      await this.staff.findForBusiness(dto.staffId, dto.businessId);
    return this.businesses.scheduleWrite(dto.businessId, async (_, session) =>
      this.blocks
        .findOneAndUpdate(
          {
            businessId: referenceFilter(dto.businessId),
            externalEventId: dto.externalEventId,
          },
          {
            $setOnInsert: { businessId: objectId(dto.businessId) },
            $set: {
              staffId: dto.staffId?.toLowerCase() ?? null,
              title: dto.title ?? 'External calendar event',
              startTime,
              endTime,
            },
          },
          { session, upsert: true, returnDocument: 'after' },
        )
        .exec(),
    );
  }

  async removeExternalBlock(businessId: string, externalEventId: string) {
    const result = await this.blocks
      .deleteOne({ businessId: referenceFilter(businessId), externalEventId })
      .exec();
    return { deleted: result.deletedCount > 0 };
  }
}
