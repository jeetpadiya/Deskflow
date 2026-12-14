import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateBusinessDto } from './dto/create-business.dto.js';
import { UpdateBusinessDto } from './dto/update-business.dto.js';
import { Business, BusinessDocument } from './schemas/business.schema.js';

@Injectable()
export class BusinessesService {
  constructor(
    @InjectModel(Business.name)
    private readonly businessModel: Model<BusinessDocument>,
  ) {}

  async create(
    ownerId: string,
    dto: CreateBusinessDto,
  ): Promise<BusinessDocument> {
    const existing = await this.businessModel
      .findOne({ slug: dto.slug.toLowerCase() })
      .exec();
    if (existing) {
      throw new ConflictException(`Business slug "${dto.slug}" already exists`);
    }

    const workingHours =
      dto.workingHours && dto.workingHours.length > 0
        ? dto.workingHours
        : [1, 2, 3, 4, 5].map((dayOfWeek) => ({
            dayOfWeek,
            openTime: '09:00',
            closeTime: '17:00',
            isClosed: false,
          }));

    return this.businessModel.create({
      ownerId: new Types.ObjectId(ownerId),
      name: dto.name,
      slug: dto.slug,
      timezone: dto.timezone,
      phone: dto.phone,
      email: dto.email,
      n8nWebhooks: dto.n8nWebhooks,
      workingHours,
    });
  }

  async findByOwner(ownerId: string): Promise<BusinessDocument[]> {
    return this.businessModel
      .find({ ownerId: new Types.ObjectId(ownerId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  async findById(id: string): Promise<BusinessDocument> {
    const business = await this.businessModel.findById(id).exec();
    if (!business) {
      throw new NotFoundException(`Business ${id} not found`);
    }
    return business;
  }

  async findBySlug(slug: string): Promise<BusinessDocument> {
    const business = await this.businessModel
      .findOne({ slug: slug.toLowerCase() })
      .exec();
    if (!business) {
      throw new NotFoundException(`Business "${slug}" not found`);
    }
    return business;
  }

  async update(
    id: string,
    ownerId: string,
    dto: UpdateBusinessDto,
  ): Promise<BusinessDocument> {
    const updated = await this.businessModel
      .findOneAndUpdate(
        { _id: id, ownerId: new Types.ObjectId(ownerId) },
        { $set: dto },
        { new: true },
      )
      .exec();
    if (!updated) {
      throw new NotFoundException(`Business ${id} not found`);
    }
    return updated;
  }
}
