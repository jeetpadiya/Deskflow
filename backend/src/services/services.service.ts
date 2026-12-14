import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BusinessesService } from '../businesses/businesses.service.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { Service, ServiceDocument } from './schemas/service.schema.js';

@Injectable()
export class ServicesService {
  constructor(
    @InjectModel(Service.name)
    private readonly serviceModel: Model<ServiceDocument>,
    private readonly businessesService: BusinessesService,
  ) {}

  async create(dto: CreateServiceDto): Promise<ServiceDocument> {
    await this.businessesService.findById(dto.businessId);
    return this.serviceModel.create({
      businessId: dto.businessId,
      name: dto.name,
      description: dto.description,
      durationMinutes: dto.durationMinutes,
      bufferMinutes: dto.bufferMinutes,
      price: dto.price,
      depositAmount: dto.depositAmount ?? 0,
      isActive: dto.isActive,
    });
  }

  async findByBusiness(
    businessId: string,
    includeInactive = false,
  ): Promise<ServiceDocument[]> {
    const filter: Record<string, unknown> = { businessId };
    if (!includeInactive) {
      filter.isActive = true;
    }
    return this.serviceModel.find(filter).sort({ name: 1 }).exec();
  }

  async update(id: string, dto: UpdateServiceDto): Promise<ServiceDocument> {
    const updated = await this.serviceModel
      .findByIdAndUpdate(id, { $set: dto }, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Service ${id} not found`);
    }
    return updated;
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const deleted = await this.serviceModel.findByIdAndDelete(id).exec();
    if (!deleted) {
      throw new NotFoundException(`Service ${id} not found`);
    }
    return { deleted: true };
  }

  async findById(id: string): Promise<ServiceDocument> {
    const service = await this.serviceModel.findById(id).exec();
    if (!service) {
      throw new NotFoundException(`Service ${id} not found`);
    }
    return service;
  }
}
