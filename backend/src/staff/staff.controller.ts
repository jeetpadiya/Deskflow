import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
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
  create(@Body() dto: CreateStaffDto) {
    return this.staffService.create(dto);
  }

  @Post(':id/resend-invite')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  resendInvite(@Param('id') id: string) {
    return this.staffService.resendInvite(id);
  }

  @Get('invite/:token')
  getInviteDetails(@Param('token') token: string) {
    return this.staffService.getInviteDetails(token);
  }

  @Post('invite/:token/accept')
  acceptInvite(
    @Param('token') token: string,
    @Body() dto: AcceptInviteDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.staffService.acceptInvite(token, dto.password, res);
  }

  @Get()
  findByBusiness(
    @Query('businessId') businessId: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.staffService.findByBusiness(
      businessId,
      includeInactive === 'true',
    );
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.staffService.findById(id);
  }

  @Patch(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  update(@Param('id') id: string, @Body() dto: UpdateStaffDto) {
    return this.staffService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  remove(@Param('id') id: string) {
    return this.staffService.remove(id);
  }
}
