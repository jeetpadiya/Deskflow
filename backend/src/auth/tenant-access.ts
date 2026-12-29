import {
  BadRequestException,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Business } from '../businesses/schemas/business.schema.js';
import { Staff } from '../staff/schemas/staff.schema.js';
import type { AuthenticatedRequest } from './jwt-cookie.guard.js';
import { User } from './schemas/user.schema.js';

export type TenantUser =
  | { sub: string; role: 'owner'; businessIds: string[] }
  | { sub: string; role: 'staff'; businessId: string; staffId: string };

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): TenantUser => {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new UnauthorizedException();
    return user;
  },
);

export function objectId(value: string): string {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw new BadRequestException('Expected a valid resource ID');
  }
  return value.toLowerCase();
}

// Existing reference fields contain both hex strings and BSON ObjectIds.
// Match only the authorized IDs, in either stored representation.
export function referenceFilter(...ids: string[]) {
  return {
    $in: ids.flatMap((value) => {
      const id = objectId(value);
      return [id, new Types.ObjectId(id)];
    }),
  };
}

export function requireBusiness(user: TenantUser, businessId: string): string {
  const id = objectId(businessId);
  const allowed =
    user.role === 'owner'
      ? user.businessIds.includes(id)
      : user.businessId === id;
  if (!allowed) throw new NotFoundException('Business not found');
  return id;
}

export function ownedBusiness(user: TenantUser, businessId: string): string {
  if (user.role !== 'owner') throw new ForbiddenException();
  return requireBusiness(user, businessId);
}

export function ownedResource(user: TenantUser, id: string) {
  if (user.role !== 'owner') throw new ForbiddenException();
  return {
    _id: objectId(id),
    businessId: referenceFilter(...user.businessIds),
  };
}

@Injectable()
export class TenantAccess {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(Business.name) private readonly businesses: Model<Business>,
    @InjectModel(Staff.name) private readonly staff: Model<Staff>,
  ) {}

  // Only the subject comes from the token. Membership can change during a session.
  async resolve(sub: string): Promise<TenantUser> {
    const user = await this.users
      .findById(sub)
      .select('role email businessId staffId')
      .exec();
    if (!user) throw new UnauthorizedException();
    if (user.role === 'owner') {
      const ids = await this.businesses
        .distinct('_id', { ownerId: referenceFilter(sub) })
        .exec();
      return { sub, role: 'owner', businessIds: ids.map(String) };
    }
    return this.activeStaff(sub, user);
  }

  async activeStaff(sub: string, user: User): Promise<TenantUser> {
    if (
      user.role !== 'staff' ||
      !user.businessId ||
      !user.staffId ||
      !(await this.staff
        .exists({
          _id: user.staffId,
          businessId: referenceFilter(user.businessId.toString()),
          email: user.email,
          isActive: true,
          inviteStatus: 'accepted',
        })
        .exec())
    ) {
      throw new UnauthorizedException('Staff membership is inactive');
    }
    return {
      sub,
      role: 'staff',
      businessId: user.businessId.toString(),
      staffId: user.staffId.toString(),
    };
  }
}
