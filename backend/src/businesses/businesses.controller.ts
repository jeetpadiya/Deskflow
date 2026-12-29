import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedRequest,
  JwtCookieGuard,
} from '../auth/jwt-cookie.guard.js';
import { OwnerGuard } from '../common/guards/owner.guard.js';
import { BusinessesService } from './businesses.service.js';
import { CreateBusinessDto } from './dto/create-business.dto.js';
import { UpdateBusinessDto } from './dto/update-business.dto.js';

@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  @Post()
  @UseGuards(JwtCookieGuard, OwnerGuard)
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateBusinessDto) {
    return this.businessesService.create(req.user!.sub, dto);
  }

  @Get()
  @UseGuards(JwtCookieGuard)
  async findMine(@Req() req: AuthenticatedRequest) {
    if (req.user?.role === 'staff') {
      return [await this.businessesService.findPublicById(req.user.businessId)];
    }
    return this.businessesService.findByOwner(req.user!.sub);
  }

  @Get('slug/:slug')
  findBySlug(@Param('slug') slug: string) {
    return this.businessesService.findBySlug(slug);
  }

  @Get(':id')
  findById(@Param('id') id: string) {
    return this.businessesService.findPublicById(id);
  }

  @Patch(':id')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  update(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateBusinessDto,
  ) {
    return this.businessesService.update(id, req.user!.sub, dto);
  }
}
