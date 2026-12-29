import type { TimelinePage } from '../common/timeline-page.js';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  ownedBusiness,
  ownedResource,
  type TenantUser,
  referenceFilter,
} from '../auth/tenant-access.js';
import { AutomationService } from '../automation/automation.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';
import { Lead, LeadDocument, LeadStatus } from './schemas/lead.schema.js';

@Injectable()
export class LeadsService {
  constructor(
    @InjectModel(Lead.name)
    private readonly leadModel: Model<LeadDocument>,
    private readonly businessesService: BusinessesService,
    private readonly automationService: AutomationService,
  ) {}

  async create(dto: CreateLeadDto) {
    if (!dto.email && !dto.phone)
      throw new BadRequestException('Provide an email address or phone number');
    const business = await this.businessesService.findById(dto.businessId);
    if (!business.isActive) throw new NotFoundException('Business not found');
    const lead = await this.leadModel.create({
      businessId: business._id.toString(),
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      source: dto.source,
      message: dto.message,
    });

    await this.automationService.dispatchEvent(business, 'lead.created', {
      leadId: lead._id.toString(),
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      source: lead.source,
      status: lead.status,
      message: lead.message,
    });

    return { _id: lead._id, status: lead.status };
  }

  async findByBusiness(
    user: TenantUser,
    businessId: string,
    page: TimelinePage,
  ): Promise<LeadDocument[]> {
    const filter: Record<string, unknown> = {
      businessId: referenceFilter(ownedBusiness(user, businessId)),
    };
    return this.leadModel
      .find({ ...filter, ...page.filter })
      .sort(page.sort)
      .limit(page.limit + 1)
      .exec();
  }

  async updateStatus(
    user: TenantUser,
    id: string,
    status: LeadStatus,
  ): Promise<LeadDocument> {
    const lead = await this.leadModel
      .findOneAndUpdate(
        ownedResource(user, id),
        { $set: { status } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!lead) {
      throw new NotFoundException(`Lead ${id} not found`);
    }
    return lead;
  }
}
