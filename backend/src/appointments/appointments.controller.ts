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
import { AuthService } from '../auth/auth.service.js';
import {
  type AuthenticatedRequest,
  JwtCookieGuard,
} from '../auth/jwt-cookie.guard.js';
import { N8nApiKeyGuard } from '../common/guards/n8n-api-key.guard.js';
import { AppointmentsService } from './appointments.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { RescheduleAppointmentDto } from './dto/reschedule-appointment.dto.js';
import { UpdateAppointmentStatusDto } from './dto/update-appointment-status.dto.js';
import { UpsertCalendarBlockDto } from './dto/upsert-calendar-block.dto.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';
import type { AppointmentStatus } from './schemas/appointment.schema.js';

@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointmentsService: AppointmentsService,
    private readonly authService: AuthService,
  ) {}

  @Post()
  create(@Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.create(dto);
  }

  @Post('verify-payment')
  verifyPayment(@Body() dto: VerifyPaymentDto) {
    return this.appointmentsService.verifyPayment(dto);
  }

  @Get()
  @UseGuards(JwtCookieGuard)
  async findByBusiness(
    @Req() req: AuthenticatedRequest,
    @Query('businessId') businessId: string,
    @Query('status') status?: AppointmentStatus,
  ) {
    let staffId: string | undefined;
    if (req.user?.role === 'staff') {
      const { user } = await this.authService.getProfile(req.user.sub);
      staffId = user.staffId;
    }
    return this.appointmentsService.findByBusiness(businessId, status, staffId);
  }

  @Get('availability')
  getAvailability(
    @Query('businessId') businessId: string,
    @Query('serviceId') serviceId: string,
    @Query('date') date: string,
    @Query('staffId') staffId?: string,
  ) {
    return this.appointmentsService.getAvailableSlots(
      businessId,
      serviceId,
      date,
      staffId,
    );
  }

  @Patch(':id/status')
  @UseGuards(JwtCookieGuard)
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto,
  ) {
    return this.appointmentsService.updateStatus(id, dto.status);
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
    return this.appointmentsService.upsertExternalBlock(dto);
  }

  @Delete('external-blocks/:externalEventId')
  @UseGuards(N8nApiKeyGuard)
  removeExternalBlock(
    @Param('externalEventId') externalEventId: string,
    @Query('businessId') businessId: string,
  ) {
    return this.appointmentsService.removeExternalBlock(
      businessId,
      externalEventId,
    );
  }
}
