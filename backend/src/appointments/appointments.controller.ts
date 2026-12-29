import { TimelinePage, type TimelineQuery } from '../common/timeline-page.js';
import { Throttle } from '@nestjs/throttler';
import {
  Body,
  Headers,
  HttpCode,
  type RawBodyRequest,
  Req,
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
import type { Request, Response } from 'express';
import { CurrentUser, type TenantUser } from '../auth/tenant-access.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { N8nApiKeyGuard } from '../common/guards/n8n-api-key.guard.js';
import { DepositsService } from './deposits.service.js';
import { SchedulingService } from './scheduling.service.js';
import { AppointmentsService } from './appointments.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { RescheduleAppointmentDto } from './dto/reschedule-appointment.dto.js';
import { UpdateAppointmentStatusDto } from './dto/update-appointment-status.dto.js';
import { UpsertCalendarBlockDto } from './dto/upsert-calendar-block.dto.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';

@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointmentsService: AppointmentsService,
    private readonly deposits: DepositsService,
    private readonly scheduling: SchedulingService,
  ) {}

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  create(@Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.create(dto);
  }

  @Post('verify-payment')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  verifyPayment(@Body() dto: VerifyPaymentDto) {
    return this.deposits.verify(dto);
  }

  @Post('razorpay/webhook')
  @Throttle({ default: { limit: 600, ttl: 60000 } })
  @HttpCode(200)
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature?: string,
  ) {
    return this.deposits.webhook(req.rawBody, signature);
  }

  @Get()
  @UseGuards(JwtCookieGuard)
  async findByBusiness(
    @CurrentUser() user: TenantUser,
    @Query() query: TimelineQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    const page = new TimelinePage(
      query,
      'startTime',
      1,
      ['pending', 'confirmed', 'completed', 'no_show', 'cancelled'],
      ['customerName', 'customerEmail', 'customerPhone'],
    );
    const items = await this.appointmentsService.findByBusiness(
      user,
      query.businessId,
      page,
    );
    return page.respond(items, response);
  }

  @Get('availability')
  getAvailability(
    @Query('businessId') businessId: string,
    @Query('serviceId') serviceId: string,
    @Query('date') date: string,
    @Query('staffId') staffId?: string,
  ) {
    return this.scheduling.available(businessId, serviceId, date, staffId);
  }

  @Patch(':id/status')
  @UseGuards(JwtCookieGuard)
  updateStatus(
    @CurrentUser() user: TenantUser,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    return this.appointmentsService.updateStatus(user, id, dto.status);
  }

  @Get('manage/:token')
  findByManageToken(@Param('token') token: string) {
    return this.appointmentsService.findByManageToken(token);
  }

  @Patch('manage/:token/reschedule')
  rescheduleByToken(
    @Param('token') token: string,
    @Body() dto: RescheduleAppointmentDto,
  ) {
    return this.appointmentsService.rescheduleByToken(token, dto.startTime);
  }

  @Patch('manage/:token/cancel')
  cancelByToken(@Param('token') token: string) {
    return this.appointmentsService.cancelByToken(token);
  }

  @Post('external-blocks')
  @UseGuards(N8nApiKeyGuard)
  upsertExternalBlock(@Body() dto: UpsertCalendarBlockDto) {
    return this.scheduling.upsertExternalBlock(dto);
  }

  @Delete('external-blocks/:externalEventId')
  @UseGuards(N8nApiKeyGuard)
  removeExternalBlock(
    @Param('externalEventId') externalEventId: string,
    @Query('businessId') businessId: string,
  ) {
    return this.scheduling.removeExternalBlock(businessId, externalEventId);
  }
}
