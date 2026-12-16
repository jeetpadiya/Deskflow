import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { OwnerGuard } from '../common/guards/owner.guard.js';
import { CreateLeadDto } from './dto/create-lead.dto.js';
import { UpdateLeadStatusDto } from './dto/update-lead-status.dto.js';
import { LeadsService } from './leads.service.js';
import type { LeadStatus } from './schemas/lead.schema.js';

@Controller('leads')
export class LeadsController {
  constructor(private readonly leadsService: LeadsService) {}

  @Post()
  create(@Body() dto: CreateLeadDto) {
    return this.leadsService.create(dto);
  }

  @Get()
  @UseGuards(JwtCookieGuard, OwnerGuard)
  findByBusiness(
    @Query('businessId') businessId: string,
    @Query('status') status?: LeadStatus,
  ) {
    return this.leadsService.findByBusiness(businessId, status);
  }

  @Patch(':id/status')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateLeadStatusDto) {
    return this.leadsService.updateStatus(id, dto.status);
  }
}
