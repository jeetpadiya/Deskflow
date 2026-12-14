import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BusinessesService } from '../businesses/businesses.service.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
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
      isActive: dto.isActive,
    });
  }

  async findByBusiness(businessId: string): Promise<ServiceDocument[]> {
    return this.serviceModel
      .find({ businessId, isActive: true })
      .sort({ name: 1 })
      .exec();
  }

  async findById(id: string): Promise<ServiceDocument> {
    const service = await this.serviceModel.findById(id).exec();
    if (!service) {
      throw new NotFoundException(`Service ${id} not found`);
    }
    return service;
  }
}
