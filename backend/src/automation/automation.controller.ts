import type { Response } from 'express';
import { TimelinePage, type TimelineQuery } from '../common/timeline-page.js';
import { Throttle } from '@nestjs/throttler';
import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type TenantUser } from '../auth/tenant-access.js';
import { JwtCookieGuard } from '../auth/jwt-cookie.guard.js';
import { N8nApiKeyGuard } from '../common/guards/n8n-api-key.guard.js';
import { OwnerGuard } from '../common/guards/owner.guard.js';
import { AutomationService } from './automation.service.js';
import { N8nCallbackDto } from './dto/n8n-callback.dto.js';
import { TestWebhookDto } from './dto/test-webhook.dto.js';

@Controller('automation')
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  @Get('logs')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  async findLogs(
    @CurrentUser() user: TenantUser,
    @Query() query: TimelineQuery,
    @Res({ passthrough: true }) response: Response,
  ) {
    const page = new TimelinePage(query, 'createdAt', -1, [
      'sent',
      'failed',
      'callback_received',
    ]);
    const items = await this.automationService.findLogsByBusiness(
      user,
      query.businessId,
      page,
    );
    return page.respond(items, response);
  }

  @Post('test')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseGuards(JwtCookieGuard, OwnerGuard)
  sendTest(@CurrentUser() user: TenantUser, @Body() dto: TestWebhookDto) {
    return this.automationService.sendTestWebhook(user, dto);
  }

  @Post('callbacks')
  @UseGuards(N8nApiKeyGuard)
  recordCallback(@Body() dto: N8nCallbackDto) {
    return this.automationService.recordCallback(dto);
  }
}
