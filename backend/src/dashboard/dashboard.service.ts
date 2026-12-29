import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { DateTime } from 'luxon';
import { Model, type PipelineStage } from 'mongoose';
import { Appointment } from '../appointments/schemas/appointment.schema.js';
import {
  referenceFilter,
  requireBusiness,
  type TenantUser,
} from '../auth/tenant-access.js';
import { AutomationLog } from '../automation/schemas/automation-log.schema.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { Lead } from '../leads/schemas/lead.schema.js';

type Counts = { _id: string; count: number }[];
interface Breakdown {
  status: Counts;
  daily: Counts;
  service?: Counts;
}

function breakdown(rows: Breakdown) {
  const counts = (groups: Counts) =>
    Object.fromEntries(groups.map((group) => [group._id, group.count]));
  return {
    total: rows.status.reduce((sum, row) => sum + row.count, 0),
    status: counts(rows.status),
    daily: counts(rows.daily),
    service: counts(rows.service ?? []),
  };
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Appointment.name)
    private readonly appointments: Model<Appointment>,
    @InjectModel(Lead.name) private readonly leads: Model<Lead>,
    @InjectModel(AutomationLog.name)
    private readonly logs: Model<AutomationLog>,
    private readonly businesses: BusinessesService,
  ) {}

  async summary(user: TenantUser, id: string) {
    const businessId = referenceFilter(requireBusiness(user, id));
    if (user.role === 'staff') {
      const total = await this.appointments
        .countDocuments({ businessId, staffId: referenceFilter(user.staffId) })
        .exec();
      return { appointments: { total } };
    }

    const { timezone } = await this.businesses.findById(id);
    const today = DateTime.now().setZone(timezone).startOf('day');
    if (!today.isValid)
      throw new BadRequestException('Invalid business timezone');
    const range = {
      $gte: today.minus({ days: 6 }).toJSDate(),
      $lt: today.plus({ days: 1 }).toJSDate(),
    };
    const pipeline = (field: 'startTime' | 'createdAt'): PipelineStage[] => [
      { $match: { businessId } },
      {
        $facet: {
          status: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          daily: [
            { $match: { [field]: range } },
            {
              $group: {
                _id: {
                  $dateToString: {
                    date: '$' + field,
                    format: '%Y-%m-%d',
                    timezone,
                  },
                },
                count: { $sum: 1 },
              },
            },
          ],
          ...(field === 'startTime'
            ? {
                service: [
                  {
                    $group: {
                      _id: { $toString: '$serviceId' },
                      count: { $sum: 1 },
                    },
                  },
                ],
              }
            : {}),
        },
      },
    ];
    const [[appointments], [leads], logs] = await Promise.all([
      this.appointments.aggregate<Breakdown>(pipeline('startTime')).exec(),
      this.leads.aggregate<Breakdown>(pipeline('createdAt')).exec(),
      this.logs.countDocuments({ businessId }).exec(),
    ]);
    return {
      appointments: breakdown(appointments),
      leads: breakdown(leads),
      logs,
    };
  }
}
