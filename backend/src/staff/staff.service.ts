import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Response } from 'express';
import { Model, Types } from 'mongoose';
import { AuthService } from '../auth/auth.service.js';
import { AutomationService } from '../automation/automation.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { Staff, StaffDocument } from './schemas/staff.schema.js';

@Injectable()
export class StaffService {
  constructor(
    @InjectModel(Staff.name)
    private readonly staffModel: Model<StaffDocument>,
    private readonly businessesService: BusinessesService,
    private readonly automationService: AutomationService,
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  async create(dto: CreateStaffDto): Promise<StaffDocument> {
    const business = await this.businessesService.findById(dto.businessId);
    const hasEmail = Boolean(dto.email?.trim());
    const inviteToken = hasEmail ? randomBytes(24).toString('hex') : undefined;

    const staff = await this.staffModel.create({
      businessId: dto.businessId,
      name: dto.name,
      roleTitle: dto.roleTitle,
      email: dto.email,
      serviceIds: (dto.serviceIds ?? []).map((id) => new Types.ObjectId(id)),
      isActive: dto.isActive ?? true,
      inviteToken,
      inviteStatus: hasEmail ? 'pending' : 'none',
    });

    if (hasEmail && inviteToken) {
      await this.dispatchInvite(business, staff, inviteToken);
    }

    return staff;
  }

  async resendInvite(id: string): Promise<StaffDocument> {
    const staff = await this.findById(id);
    if (!staff.email) {
      throw new BadRequestException(
        'Add an email address to this staff member before sending an invite',
      );
    }

    const inviteToken = randomBytes(24).toString('hex');
    staff.inviteToken = inviteToken;
    staff.inviteStatus = 'pending';
    await staff.save();

    const business = await this.businessesService.findById(
      staff.businessId.toString(),
    );
    await this.dispatchInvite(business, staff, inviteToken);
    return staff;
  }

  async getInviteDetails(token: string) {
    const staff = await this.staffModel.findOne({ inviteToken: token }).exec();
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
    const staff = await this.staffModel.findOne({ inviteToken: token }).exec();
    if (!staff || !staff.email) {
      throw new NotFoundException('Invite link is invalid or expired');
    }

    const business = await this.businessesService.findById(
      staff.businessId.toString(),
    );

    const result = await this.authService.createOrActivateStaffUser(
      {
        name: staff.name,
        businessName: business.name,
        businessId: business._id.toString(),
        staffId: staff._id.toString(),
        email: staff.email,
        password,
      },
      res,
    );

    staff.inviteStatus = 'accepted';
    staff.inviteToken = undefined;
    await staff.save();

    return result;
  }

  async findByBusiness(
    businessId: string,
    includeInactive = false,
  ): Promise<StaffDocument[]> {
    const filter: Record<string, unknown> = { businessId };
    if (!includeInactive) {
      filter.isActive = true;
    }
    return this.staffModel.find(filter).sort({ name: 1 }).exec();
  }

  async findEligibleForService(
    businessId: string,
    serviceId: string,
  ): Promise<StaffDocument[]> {
    const activeStaff = await this.findByBusiness(businessId, false);
    return activeStaff.filter(
      (member) =>
        member.serviceIds.length === 0 ||
        member.serviceIds.some((id) => id.toString() === serviceId),
    );
  }

  async findById(id: string): Promise<StaffDocument> {
    const staff = await this.staffModel.findById(id).exec();
    if (!staff) {
      throw new NotFoundException(`Staff member ${id} not found`);
    }
    return staff;
  }

  async update(id: string, dto: UpdateStaffDto): Promise<StaffDocument> {
    const updateData: Record<string, unknown> = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.roleTitle !== undefined) updateData.roleTitle = dto.roleTitle;
    if (dto.email !== undefined) updateData.email = dto.email;
    if (dto.isActive !== undefined) updateData.isActive = dto.isActive;
    if (dto.serviceIds !== undefined) {
      updateData.serviceIds = dto.serviceIds.map(
        (sid) => new Types.ObjectId(sid),
      );
    }

    const updated = await this.staffModel
      .findByIdAndUpdate(id, { $set: updateData }, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Staff member ${id} not found`);
    }
    return updated;
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const deleted = await this.staffModel.findByIdAndDelete(id).exec();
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
      this.configService.get<string>('FRONTEND_URL') ??
      'http://localhost:3000';
    const inviteUrl = `${frontendBase}/invite/${inviteToken}`;

    await this.automationService.dispatchEvent(business, 'staff.invited', {
      staffId: staff._id.toString(),
      staffName: staff.name,
      staffEmail: staff.email,
      roleTitle: staff.roleTitle ?? 'Specialist',
      inviteToken,
      inviteUrl,
    });
  }
}
