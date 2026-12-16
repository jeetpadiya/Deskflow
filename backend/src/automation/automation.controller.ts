import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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
  findLogs(@Query('businessId') businessId: string) {
    return this.automationService.findLogsByBusiness(businessId);
  }

  @Post('test')
  @UseGuards(JwtCookieGuard, OwnerGuard)
  sendTest(@Body() dto: TestWebhookDto) {
    return this.automationService.sendTestWebhook(dto);
  }

  @Post('callbacks')
  @UseGuards(N8nApiKeyGuard)
  recordCallback(@Body() dto: N8nCallbackDto) {
    return this.automationService.recordCallback(dto);
  }
}
