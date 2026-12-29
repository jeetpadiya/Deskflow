import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Response } from 'express';
import { type ClientSession, Model, Types } from 'mongoose';
import {
  objectId,
  ownedBusiness,
  ownedResource,
  requireBusiness,
  type TenantUser,
  referenceFilter,
} from '../auth/tenant-access.js';
import { AuthService } from '../auth/auth.service.js';
import { AutomationService } from '../automation/automation.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { ServicesService } from '../services/services.service.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { Staff, StaffDocument } from './schemas/staff.schema.js';

const inviteExpiry = () => new Date(Date.now() + 72 * 3600000);

const publicFields = 'businessId name roleTitle serviceIds isActive';

@Injectable()
export class StaffService {
  constructor(
    @InjectModel(Staff.name)
    private readonly staffModel: Model<StaffDocument>,
    private readonly businessesService: BusinessesService,
    private readonly automationService: AutomationService,
    private readonly authService: AuthService,
    private readonly servicesService: ServicesService,
    private readonly configService: ConfigService,
  ) {}

  async create(user: TenantUser, dto: CreateStaffDto): Promise<StaffDocument> {
    const businessId = ownedBusiness(user, dto.businessId);
    const business = await this.businessesService.findById(businessId);
    await this.servicesService.assertAssignedServices(
      businessId,
      dto.serviceIds ?? [],
    );
    const hasEmail = dto.isActive !== false && Boolean(dto.email?.trim());
    const inviteToken = hasEmail ? randomBytes(24).toString('hex') : undefined;

    const staff = await this.staffModel.create({
      businessId,
      name: dto.name,
      roleTitle: dto.roleTitle,
      email: dto.email,
      serviceIds: (dto.serviceIds ?? []).map((id) => new Types.ObjectId(id)),
      isActive: dto.isActive ?? true,
      inviteToken,
      inviteExpiresAt: hasEmail ? inviteExpiry() : undefined,
      inviteStatus: hasEmail ? 'pending' : 'none',
    });

    if (hasEmail && inviteToken) {
      await this.dispatchInvite(business, staff, inviteToken);
    }

    return staff;
  }

  async resendInvite(user: TenantUser, id: string): Promise<StaffDocument> {
    const inviteToken = randomBytes(24).toString('hex');
    const staff = await this.staffModel
      .findOneAndUpdate(
        {
          ...ownedResource(user, id),
          isActive: true,
          email: { $type: 'string', $ne: '' },
          inviteStatus: { $ne: 'accepted' },
        },
        {
          $set: {
            inviteToken,
            inviteExpiresAt: inviteExpiry(),
            inviteStatus: 'pending',
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (!staff) throw new NotFoundException('No eligible staff member found');

    const business = await this.businessesService.findById(
      staff.businessId.toString(),
    );
    await this.dispatchInvite(business, staff, inviteToken);
    return staff;
  }

  async getInviteDetails(token: string) {
    const staff = await this.staffModel
      .findOne({
        inviteToken: token,
        inviteExpiresAt: { $gt: new Date() },
        isActive: true,
        inviteStatus: 'pending',
      })
      .exec();
    if (!staff) {
      throw new NotFoundException('Invite link is invalid or expired');
    }
    const business = await this.businessesService.findById(
      staff.businessId.toString(),
    );

    return {
      staffName: staff.name,
      email: staff.email,
      roleTitle: staff.roleTitle,
      inviteStatus: staff.inviteStatus,
      businessName: business.name,
      businessSlug: business.slug,
    };
  }

  async acceptInvite(token: string, password: string, res: Response) {
    const staff = await this.staffModel
      .findOne({
        inviteToken: token,
        inviteExpiresAt: { $gt: new Date() },
        isActive: true,
        inviteStatus: 'pending',
      })
      .exec();
    if (!staff || !staff.email) {
      throw new NotFoundException('Invite link is invalid or expired');
    }

    const business = await this.businessesService.findById(
      staff.businessId.toString(),
    );

    const claimed = await this.staffModel
      .updateOne(
        {
          _id: staff._id,
          businessId: staff.businessId,
          email: staff.email,
          inviteToken: token,
          inviteExpiresAt: { $gt: new Date() },
          inviteStatus: 'pending',
          isActive: true,
        },
        {
          $set: { inviteStatus: 'accepted' },
          $unset: { inviteToken: 1, inviteExpiresAt: 1 },
        },
      )
      .exec();
    if (!claimed.matchedCount)
      throw new NotFoundException('Invite link is invalid or expired');

    let user;
    try {
      user = await this.authService.createStaffUser({
        name: staff.name,
        businessName: business.name,
        businessId: business._id.toString(),
        staffId: staff._id.toString(),
        email: staff.email,
        password,
      });
    } catch (error) {
      await this.staffModel
        .updateOne(
          {
            _id: staff._id,
            businessId: staff.businessId,
            inviteStatus: 'accepted',
          },
          { $set: { inviteStatus: 'none' } },
        )
        .exec();
      throw error;
    }
    return this.authService.startSession(user, res);
  }

  async findByBusiness(
    businessId: string,
    user?: TenantUser,
  ): Promise<StaffDocument[]> {
    const id = user ? requireBusiness(user, businessId) : objectId(businessId);
    const owner = user?.role === 'owner';
    const scope = { businessId: referenceFilter(id) };
    return this.staffModel
      .find(owner ? scope : { ...scope, isActive: true })
      .select(owner ? '-inviteToken' : publicFields)
      .sort({ name: 1 })
      .exec();
  }

  async bookingStaff(businessId: string, session?: ClientSession) {
    return this.staffModel
      .find(
        { businessId: referenceFilter(businessId) },
        publicFields,
        session ? { session } : undefined,
      )
      .sort({ name: 1, _id: 1 })
      .exec();
  }

  async findPublicById(id: string) {
    const member = await this.staffModel
      .findOne({ _id: objectId(id), isActive: true })
      .select(publicFields)
      .exec();
    if (!member) throw new NotFoundException('Staff member not found');
    return member;
  }

  async findForBusiness(
    id: string,
    businessId: string,
  ): Promise<StaffDocument> {
    const staff = await this.staffModel
      .findOne({
        _id: objectId(id),
        businessId: referenceFilter(businessId),
        isActive: true,
      })
      .exec();
    if (!staff) throw new NotFoundException('Staff member not found');
    return staff;
  }

  async update(
    user: TenantUser,
    id: string,
    dto: UpdateStaffDto,
  ): Promise<StaffDocument> {
    const scope = ownedResource(user, id);
    const member = await this.staffModel.findOne(scope).exec();
    if (!member) throw new NotFoundException('Staff member not found');
    const changedEmail =
      dto.email !== undefined && dto.email?.toLowerCase() !== member.email;
    if (changedEmail && member.inviteStatus === 'accepted') {
      throw new BadRequestException(
        'Cannot change the email of an activated account',
      );
    }
    const revokeInvite =
      member.inviteStatus === 'pending' &&
      (changedEmail || dto.isActive === false);
    const updateData: Record<string, unknown> = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.roleTitle !== undefined) updateData.roleTitle = dto.roleTitle;
    if (dto.email !== undefined) updateData.email = dto.email;
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;
    if (revokeInvite) updateData.inviteStatus = 'none';
    if (dto.serviceIds != null) {
      await this.servicesService.assertAssignedServices(
        member.businessId.toString(),
        dto.serviceIds,
      );
      updateData.serviceIds = dto.serviceIds.map(
        (sid) => new Types.ObjectId(sid),
      );
    }

    const updated = await this.staffModel
      .findOneAndUpdate(
        { ...scope, inviteStatus: member.inviteStatus },
        {
          $set: updateData,
          ...(revokeInvite
            ? { $unset: { inviteToken: 1, inviteExpiresAt: 1 } }
            : {}),
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (!updated) {
      throw new NotFoundException(`Staff member ${id} not found`);
    }
    return updated;
  }

  async remove(user: TenantUser, id: string): Promise<{ deleted: true }> {
    const deleted = await this.staffModel
      .findOneAndDelete(ownedResource(user, id))
      .exec();
    if (!deleted) {
      throw new NotFoundException(`Staff member ${id} not found`);
    }
    return { deleted: true };
  }

  private async dispatchInvite(
    business: Awaited<ReturnType<BusinessesService['findById']>>,
    staff: StaffDocument,
    inviteToken: string,
  ) {
    const frontendBase =
      this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    const inviteUrl = `${frontendBase}/invite/${inviteToken}`;

    await this.automationService.dispatchEvent(business, 'staff.invited', {
      staffId: staff._id.toString(),
      staffName: staff.name,
      staffEmail: staff.email,
      roleTitle: staff.roleTitle ?? 'Specialist',
      inviteUrl,
    });
  }
}
