import { TimelinePage, type TimelineQuery } from '../common/timeline-page.js';
import { Throttle } from '@nestjs/throttler';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type TenantUser } from '../auth/tenant-access.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { OwnerGuard } from '../common/guards/owner.guard.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';
import { UpdateLeadStatusDto } from './dto/update-lead-status.dto.js';
import { LeadsService } from './leads.service.js';
import type { Response } from 'express';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  create(@Body() dto: CreateLeadDto) {
    return this.leadsService.create(dto);
  }

  @Get()
  @UseGuards(JwtCookieGuard, OwnerGuard)
  async findByBusiness(
    @CurrentUser() user: TenantUser,
    @Query() query: TimelineQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    const page = new TimelinePage(
      query,
      'createdAt',
      -1,
      ['new', 'contacted', 'qualified', 'booked', 'lost'],
      ['name', 'email', 'phone'],
    );
    const items = await this.leadsService.findByBusiness(
      user,
      query.businessId,
      page,
    );
    return page.respond(items, response);
  }

  @Patch(':id/status')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  updateStatus(
    @CurrentUser() user: TenantUser,
    @Param('id') id: string,
    @Body() dto: UpdateLeadStatusDto,
  ) {
    return this.leadsService.updateStatus(user, id, dto.status);
  }
}
