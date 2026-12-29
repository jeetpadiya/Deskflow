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
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type TenantUser } from '../auth/tenant-access.js';
import {
  type AuthenticatedRequest,
  CatalogGuard,
  JwtCookieGuard,
} from '../auth/jwt-cookie.guard.js';
import { OwnerGuard } from '../common/guards/owner.guard.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { ServicesService } from './services.service.js';

@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Post()
  @UseGuards(JwtCookieGuard, OwnerGuard)
  create(@CurrentUser() user: TenantUser, @Body() dto: CreateServiceDto) {
    return this.servicesService.create(user, dto);
  }

  @Get()
  @UseGuards(CatalogGuard)
  findByBusiness(
    @Req() req: AuthenticatedRequest,
    @Query('businessId') businessId: string,
  ) {
    return this.servicesService.findByBusiness(businessId, req.user);
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.servicesService.findPublicById(id);
  }

  @Patch(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  update(
    @CurrentUser() user: TenantUser,
    @Param('id') id: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.servicesService.update(user, id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  remove(@CurrentUser() user: TenantUser, @Param('id') id: string) {
    return this.servicesService.remove(user, id);
  }
}
