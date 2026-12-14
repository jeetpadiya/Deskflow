import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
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

  async create(dto: CreateLeadDto): Promise<LeadDocument> {
    const business = await this.businessesService.findById(dto.businessId);
    const lead = await this.leadModel.create({
      businessId: dto.businessId,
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

    return lead;
  }

  async findByBusiness(
    businessId: string,
    status?: LeadStatus,
  ): Promise<LeadDocument[]> {
    const filter: Record<string, unknown> = { businessId };
    if (status) {
      filter.status = status;
    }
    return this.leadModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async updateStatus(id: string, status: LeadStatus): Promise<LeadDocument> {
    const lead = await this.leadModel
      .findByIdAndUpdate(id, { $set: { status } }, { new: true })
      .exec();
    if (!lead) {
      throw new NotFoundException(`Lead ${id} not found`);
    }
    return lead;
  }
}
