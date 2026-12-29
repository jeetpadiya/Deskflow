import type { TimelinePage } from '../common/timeline-page.js';
import { createHmac } from 'node:crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  ownedBusiness,
  type TenantUser,
  referenceFilter,
} from '../auth/tenant-access.js';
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
    }).catch(() => this.logger.error('Could not record webhook delivery'));
  }

  async sendTestWebhook(
    user: TenantUser,
    params: {
      businessId: string;
      targetUrl: string;
      event: AutomationEvent;
    },
  ) {
    const objectId = new Types.ObjectId(ownedBusiness(user, params.businessId));

    if (!this.allowedTarget(params.targetUrl))
      throw new BadRequestException('Webhook destination is not allowed');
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
      status: 'callback_received',
    });
  }

  async findLogsByBusiness(
    user: TenantUser,
    businessId: string,
    page: TimelinePage,
  ): Promise<AutomationLogDocument[]> {
    return this.logModel
      .find({
        businessId: referenceFilter(ownedBusiness(user, businessId)),
        ...page.filter,
      })
      .select('businessId event status responseCode createdAt')
      .sort(page.sort)
      .limit(page.limit + 1)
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

    const secret = this.configService.get<string>('N8N_WEBHOOK_SECRET');
    const log = { businessId: params.businessId, event: params.event };
    if (!secret || !this.allowedTarget(params.targetUrl)) {
      return this.logModel.create({
        ...log,
        status: 'failed',
        errorMessage: 'Webhook configuration is invalid',
      });
    }
    const signature = createHmac('sha256', secret).update(body).digest('hex');
    try {
      const response = await fetch(params.targetUrl, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
        headers: {
          'Content-Type': 'application/json',
          'X-Deskflow-Event': params.event,
          'X-Deskflow-Signature': signature,
        },
        body,
      });

      await response.body?.cancel();
      return this.logModel.create({
        ...log,
        status: response.ok ? 'sent' : 'failed',
        responseCode: response.status,
      });
    } catch {
      this.logger.warn('Webhook delivery failed for ' + params.event);
      return this.logModel.create({
        ...log,
        status: 'failed',
        errorMessage: 'Webhook delivery failed',
      });
    }
  }

  private allowedTarget(target: string): boolean {
    const base =
      this.configService.get<string>('N8N_WEBHOOK_BASE_URL') ??
      'http://localhost:5678/webhook';
    const extra =
      this.configService.get<string>('N8N_ALLOWED_WEBHOOK_BASES') ?? '';
    try {
      const url = new URL(target);
      if (
        url.username ||
        url.password ||
        !['http:', 'https:'].includes(url.protocol)
      )
        return false;
      return [base, ...extra.split(',')].filter(Boolean).some((value) => {
        const allowed = new URL(value.trim());
        return (
          allowed.origin === url.origin &&
          url.pathname.startsWith(allowed.pathname.replace(/\/$/, '') + '/')
        );
      });
    } catch {
      return false;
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
