import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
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
  ) {}

  async create(dto: CreateStaffDto): Promise<StaffDocument> {
    await this.businessesService.findById(dto.businessId);
    return this.staffModel.create({
      businessId: dto.businessId,
      name: dto.name,
      roleTitle: dto.roleTitle,
      email: dto.email,
      serviceIds: (dto.serviceIds ?? []).map((id) => new Types.ObjectId(id)),
      isActive: dto.isActive ?? true,
    });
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
}
