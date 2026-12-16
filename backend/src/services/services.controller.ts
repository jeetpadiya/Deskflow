import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { OwnerGuard } from '../common/guards/owner.guard.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { ServicesService } from './services.service.js';

@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Post()
  @UseGuards(JwtCookieGuard, OwnerGuard)
  create(@Body() dto: CreateServiceDto) {
    return this.servicesService.create(dto);
  }

  @Get()
  findByBusiness(
    @Query('businessId') businessId: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.servicesService.findByBusiness(
      businessId,
      includeInactive === 'true',
    );
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.servicesService.findById(id);
  }

  @Patch(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  update(@Param('id') id: string, @Body() dto: UpdateServiceDto) {
    return this.servicesService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  remove(@Param('id') id: string) {
    return this.servicesService.remove(id);
  }
}
