import { Throttle } from '@nestjs/throttler';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type TenantUser } from '../auth/tenant-access.js';
import type { Response } from 'express';
import {
  type AuthenticatedRequest,
  CatalogGuard,
  JwtCookieGuard,
} from '../auth/jwt-cookie.guard.js';
import { OwnerGuard } from '../common/guards/owner.guard.js';
import { AcceptInviteDto } from './dto/accept-invite.dto.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { StaffService } from './staff.service.js';

@Controller('staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Post()
  @UseGuards(JwtCookieGuard, OwnerGuard)
  create(@CurrentUser() user: TenantUser, @Body() dto: CreateStaffDto) {
    return this.staffService.create(user, dto);
  }

  @Post(':id/resend-invite')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  resendInvite(@CurrentUser() user: TenantUser, @Param('id') id: string) {
    return this.staffService.resendInvite(user, id);
  }

  @Get('invite/:token')
  getInviteDetails(@Param('token') token: string) {
    return this.staffService.getInviteDetails(token);
  }

  @Post('invite/:token/accept')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  acceptInvite(
    @Param('token') token: string,
    @Body() dto: AcceptInviteDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.staffService.acceptInvite(token, dto.password, res);
  }

  @Get()
  @UseGuards(CatalogGuard)
  findByBusiness(
    @Req() req: AuthenticatedRequest,
    @Query('businessId') businessId: string,
  ) {
    return this.staffService.findByBusiness(businessId, req.user);
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.staffService.findPublicById(id);
  }

  @Patch(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  update(
    @CurrentUser() user: TenantUser,
    @Param('id') id: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staffService.update(user, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  remove(@CurrentUser() user: TenantUser, @Param('id') id: string) {
    return this.staffService.remove(user, id);
  }
}
