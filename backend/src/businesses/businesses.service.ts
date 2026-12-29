import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { type ClientSession, Model, Types } from 'mongoose';
import { objectId, referenceFilter } from '../auth/tenant-access.js';
import { CreateBusinessDto } from './dto/create-business.dto.js';
import { UpdateBusinessDto } from './dto/update-business.dto.js';
import { Business, BusinessDocument } from './schemas/business.schema.js';

const publicFields =
  'name slug timezone workingHours cancellationWindowHours isActive';

@Injectable()
export class BusinessesService {
  constructor(
    @InjectModel(Business.name)
    private readonly businessModel: Model<BusinessDocument>,
    private readonly configService: ConfigService,
  ) {}

  private checkHours(hours: CreateBusinessDto['workingHours']) {
    if (!hours) return;
    if (
      new Set(hours.map((day) => day.dayOfWeek)).size !== hours.length ||
      hours.some((day) => !day.isClosed && day.openTime >= day.closeTime)
    ) {
      throw new BadRequestException(
        'Specify each weekday once and close after opening',
      );
    }
  }

  async create(
    ownerId: string,
    dto: CreateBusinessDto,
  ): Promise<BusinessDocument> {
    this.checkHours(dto.workingHours);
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

    const base =
      this.configService.get<string>('N8N_WEBHOOK_BASE_URL') ??
      'http://localhost:5678/webhook';

    const n8nWebhooks = {
      leadCreatedUrl:
        dto.n8nWebhooks?.leadCreatedUrl ?? `${base}/deskflow-lead-created`,
      appointmentBookedUrl:
        dto.n8nWebhooks?.appointmentBookedUrl ??
        `${base}/deskflow-appointment-booked`,
      appointmentStatusChangedUrl:
        dto.n8nWebhooks?.appointmentStatusChangedUrl ??
        `${base}/deskflow-status`,
    };

    return this.businessModel.create({
      ownerId: new Types.ObjectId(ownerId),
      name: dto.name,
      slug: dto.slug,
      timezone: dto.timezone,
      phone: dto.phone,
      email: dto.email,
      n8nWebhooks,
      workingHours,
      cancellationWindowHours: dto.cancellationWindowHours,
      theme: dto.theme,
      emailTemplates: dto.emailTemplates,
    });
  }

  async findByOwner(ownerId: string): Promise<BusinessDocument[]> {
    return this.businessModel
      .find({ ownerId: referenceFilter(ownerId) })
      .sort({ createdAt: -1 })
      .exec();
  }

  // All calendar writers lock the same business before reading availability.
  // MongoDB retries a transaction that loses a concurrent write conflict.
  async scheduleWrite<T>(
    id: string,
    write: (business: BusinessDocument, session: ClientSession) => Promise<T>,
  ): Promise<T> {
    return this.businessModel.db.transaction(async (session) => {
      const business = await this.businessModel
        .findOneAndUpdate(
          { _id: objectId(id), isActive: true },
          { $inc: { scheduleRevision: 1 } },
          { session, returnDocument: 'after', timestamps: false },
        )
        .exec();
      if (!business) throw new NotFoundException('Business not found');
      return write(business, session);
    });
  }

  async findById(id: string): Promise<BusinessDocument> {
    const business = await this.businessModel.findById(objectId(id)).exec();
    if (!business) {
      throw new NotFoundException(`Business ${id} not found`);
    }
    return business;
  }

  async findPublicById(id: string) {
    const business = await this.businessModel
      .findOne({ _id: objectId(id), isActive: true })
      .select(publicFields)
      .exec();
    if (!business) throw new NotFoundException('Business not found');
    return business;
  }

  async findBySlug(slug: string): Promise<BusinessDocument> {
    const business = await this.businessModel
      .findOne({ slug: slug.toLowerCase(), isActive: true })
      .select(publicFields)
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
    this.checkHours(dto.workingHours);
    const updated = await this.businessModel
      .findOneAndUpdate(
        { _id: objectId(id), ownerId: referenceFilter(ownerId) },
        { $set: dto },
        { returnDocument: 'after' },
      )
      .exec();
    if (!updated) {
      throw new NotFoundException(`Business ${id} not found`);
    }
    return updated;
  }
}
