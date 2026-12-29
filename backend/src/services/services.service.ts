import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type ClientSession, Model } from 'mongoose';
import {
  objectId,
  ownedBusiness,
  ownedResource,
  requireBusiness,
  type TenantUser,
  referenceFilter,
} from '../auth/tenant-access.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { Service, ServiceDocument } from './schemas/service.schema.js';

const catalogFields =
  'businessId name description durationMinutes bufferMinutes price depositAmount isActive';

@Injectable()
export class ServicesService {
  constructor(
    @InjectModel(Service.name)
    private readonly serviceModel: Model<ServiceDocument>,
    private readonly businessesService: BusinessesService,
  ) {}

  private checkDeposit(price: number, deposit: number) {
    if (deposit > price || (deposit > 0 && deposit < 1))
      throw new BadRequestException(
        'Deposit must be zero or between ₹1 and the service price',
      );
  }

  async create(
    user: TenantUser,
    dto: CreateServiceDto,
  ): Promise<ServiceDocument> {
    const businessId = ownedBusiness(user, dto.businessId);
    await this.businessesService.findById(businessId);
    this.checkDeposit(dto.price, dto.depositAmount ?? 0);
    return this.serviceModel.create({
      businessId,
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
    user?: TenantUser,
  ): Promise<ServiceDocument[]> {
    const filter: Record<string, unknown> = {
      businessId: referenceFilter(
        user ? requireBusiness(user, businessId) : businessId,
      ),
    };
    if (user?.role !== 'owner') {
      filter.isActive = true;
    }
    return this.serviceModel
      .find(filter)
      .select(catalogFields)
      .sort({ name: 1 })
      .exec();
  }

  async update(
    user: TenantUser,
    id: string,
    dto: UpdateServiceDto,
  ): Promise<ServiceDocument> {
    const scope = ownedResource(user, id);
    const current = await this.serviceModel.findOne(scope).exec();
    if (!current) throw new NotFoundException('Service not found');
    this.checkDeposit(
      dto.price ?? current.price,
      dto.depositAmount ?? current.depositAmount ?? 0,
    );
    const updated = await this.serviceModel
      .findOneAndUpdate(
        { ...scope, updatedAt: current.get('updatedAt') },
        { $set: dto },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();
    if (!updated) {
      throw new ConflictException('Service changed. Please retry.');
    }
    return updated;
  }

  async remove(user: TenantUser, id: string): Promise<{ deleted: true }> {
    const deleted = await this.serviceModel
      .findOneAndDelete(ownedResource(user, id))
      .exec();
    if (!deleted) {
      throw new NotFoundException(`Service ${id} not found`);
    }
    return { deleted: true };
  }

  async assertAssignedServices(businessId: string, ids: string[]) {
    const unique = [...new Set(ids.map(objectId))];
    if (!unique.length) return;
    const count = await this.serviceModel
      .countDocuments({
        businessId: referenceFilter(businessId),
        _id: { $in: unique },
      })
      .exec();
    if (count !== unique.length)
      throw new NotFoundException('Service not found');
  }

  async findPublicById(id: string): Promise<ServiceDocument> {
    const service = await this.serviceModel
      .findOne({ _id: objectId(id), isActive: true })
      .select(catalogFields)
      .exec();
    if (!service) throw new NotFoundException('Service not found');
    return service;
  }

  async findForBusiness(
    id: string,
    businessId: string,
    activeOnly = false,
    session?: ClientSession,
  ): Promise<ServiceDocument> {
    const service = await this.serviceModel
      .findOne(
        {
          _id: objectId(id),
          businessId: referenceFilter(businessId),
          ...(activeOnly ? { isActive: true } : {}),
        },
        null,
        session ? { session } : undefined,
      )
      .exec();
    if (!service) {
      throw new NotFoundException(`Service ${id} not found`);
    }
    return service;
  }
}
