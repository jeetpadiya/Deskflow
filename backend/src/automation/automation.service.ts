import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { BusinessDocument } from '../businesses/schemas/business.schema.js';
import { N8nCallbackDto } from './dto/n8n-callback.dto.js';
import {
  AutomationLog,
  AutomationLogDocument,
} from './schemas/automation-log.schema.js';

export type AutomationEvent =
  | 'lead.created'
  | 'appointment.booked'
  | 'appointment.status_changed'
  | 'staff.invited';

@Injectable()
export class AutomationService {
  private readonly logger = new Logger(AutomationService.name);

  constructor(
    @InjectModel(AutomationLog.name)
    private readonly logModel: Model<AutomationLogDocument>,
    private readonly configService: ConfigService,
  ) {}

  async dispatchEvent(
    business: BusinessDocument,
    event: AutomationEvent,
    payload: Record<string, unknown>,
  ): Promise<void> {
    const targetUrl = this.resolveWebhookUrl(business, event);
    if (!targetUrl) {
      return;
    }

    await this.sendSignedWebhook({
      businessId: business._id,
      businessName: business.name,
      event,
      targetUrl,
      payload,
    });
  }

  async sendTestWebhook(params: {
    businessId?: string;
    targetUrl: string;
    event: AutomationEvent;
  }) {
    const objectId = params.businessId
      ? new Types.ObjectId(params.businessId)
      : new Types.ObjectId();

    return this.sendSignedWebhook({
      businessId: objectId,
      businessName: 'Deskflow Test Workspace',
      event: params.event,
      targetUrl: params.targetUrl,
      payload: {
        test: true,
        customerName: 'Maya Patel',
        customerEmail: 'maya@example.com',
        customerPhone: '+15550194821',
        startTime: new Date(Date.now() + 86_400_000).toISOString(),
      },
    });
  }

  async recordCallback(dto: N8nCallbackDto): Promise<AutomationLogDocument> {
    return this.logModel.create({
      businessId: dto.businessId,
      event: dto.event,
      payload: dto.metadata,
      status: 'callback_received',
    });
  }

  async findLogsByBusiness(
    businessId: string,
  ): Promise<AutomationLogDocument[]> {
    return this.logModel
      .find({ businessId })
      .sort({ createdAt: -1 })
      .limit(100)
      .exec();
  }

  private async sendSignedWebhook(params: {
    businessId: Types.ObjectId;
    businessName: string;
    event: AutomationEvent;
    targetUrl: string;
    payload: Record<string, unknown>;
  }) {
    const body = JSON.stringify({
      event: params.event,
      businessId: params.businessId.toString(),
      businessName: params.businessName,
      timestamp: new Date().toISOString(),
      data: params.payload,
    });

    const secret = this.configService.get<string>('N8N_WEBHOOK_SECRET') ?? '';
    const signature = createHmac('sha256', secret).update(body).digest('hex');

    try {
      const response = await fetch(params.targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Deskflow-Event': params.event,
          'X-Deskflow-Signature': signature,
        },
        body,
      });

      return await this.logModel.create({
        businessId: params.businessId,
        event: params.event,
        targetUrl: params.targetUrl,
        payload: params.payload,
        status: response.ok ? 'sent' : 'failed',
        responseCode: response.status,
        errorMessage: response.ok ? undefined : response.statusText,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`n8n webhook failed for ${params.event}: ${message}`);
      return await this.logModel.create({
        businessId: params.businessId,
        event: params.event,
        targetUrl: params.targetUrl,
        payload: params.payload,
        status: 'failed',
        errorMessage: message,
      });
    }
  }

  private resolveWebhookUrl(
    business: BusinessDocument,
    event: AutomationEvent,
  ): string | undefined {
    const base =
      this.configService.get<string>('N8N_WEBHOOK_BASE_URL') ??
      'http://localhost:5678/webhook';

    switch (event) {
      case 'lead.created':
        return (
          business.n8nWebhooks?.leadCreatedUrl ||
          `${base}/deskflow-lead-created`
        );
      case 'appointment.booked':
        return (
          business.n8nWebhooks?.appointmentBookedUrl ||
          `${base}/deskflow-appointment-booked`
        );
      case 'appointment.status_changed':
        return (
          business.n8nWebhooks?.appointmentStatusChangedUrl ||
          `${base}/deskflow-status`
        );
      case 'staff.invited':
        return (
          business.n8nWebhooks?.staffInvitedUrl ||
          `${base}/deskflow-staff-invited`
        );
    }
  }
}
