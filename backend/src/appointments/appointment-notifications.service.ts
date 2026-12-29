import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AutomationService } from '../automation/automation.service.js';
import { BusinessesService } from '../businesses/businesses.service.js';
import { ServicesService } from '../services/services.service.js';
import type { AppointmentDocument } from './schemas/appointment.schema.js';

@Injectable()
export class AppointmentNotifications {
  private readonly logger = new Logger(AppointmentNotifications.name);
  constructor(
    private readonly businesses: BusinessesService,
    private readonly services: ServicesService,
    private readonly automation: AutomationService,
    private readonly config: ConfigService,
  ) {}

  async send(
    visit: AppointmentDocument,
    event: 'booked' | 'rescheduled' | 'status',
    staffName?: string,
  ) {
    // A delivery failure must not turn an already committed booking into a failed request.
    try {
      const business = await this.businesses.findById(
        visit.businessId.toString(),
      );
      const service = await this.services.findForBusiness(
        visit.serviceId.toString(),
        visit.businessId.toString(),
      );
      const manageUrl =
        visit.manageToken && visit.status === 'confirmed'
          ? (this.config.get<string>('FRONTEND_URL') ??
              'http://localhost:3000') +
            '/manage/' +
            visit.manageToken
          : '';
      const status = event === 'rescheduled' ? 'rescheduled' : visit.status;
      if (status === 'pending') return;
      const template =
        status === 'rescheduled'
          ? {
              subject: 'Appointment rescheduled: {{serviceName}}',
              body: 'Hi {{customerName}}, your visit with {{businessName}} is now scheduled for {{startTime}}. {{manageUrl}}',
            }
          : business.emailTemplates?.[status];
      const values: Record<string, string> = {
        customerName: visit.customerName,
        businessName: business.name,
        serviceName: service.name,
        manageUrl,
        startTime: visit.startTime.toLocaleString('en-IN', {
          timeZone: business.timezone,
          timeZoneName: 'short',
        }),
      };
      const render = (text: string) =>
        text.replace(
          /{{(customerName|businessName|serviceName|manageUrl|startTime)}}/g,
          (_, key: string) => values[key],
        );
      const emailBody = render(
        template?.body ??
          'Your {{serviceName}} appointment is ' +
            status +
            ' for {{startTime}}. {{manageUrl}}',
      );
      const emailSubject = render(
        template?.subject ?? 'Appointment ' + status,
      ).replace(/[\r\n]+/g, ' ');
      const emailHtml =
        '<p>' +
        emailBody
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('\n', '<br/>') +
        '</p>';
      await this.automation.dispatchEvent(
        business,
        event === 'booked'
          ? 'appointment.booked'
          : 'appointment.status_changed',
        {
          appointmentId: visit._id.toString(),
          serviceId: visit.serviceId.toString(),
          serviceName: service.name,
          staffId: visit.staffId?.toString(),
          staffName,
          customerName: visit.customerName,
          customerEmail: visit.customerEmail,
          customerPhone: visit.customerPhone,
          startTime: visit.startTime.toISOString(),
          endTime: visit.endTime.toISOString(),
          timezone: business.timezone,
          status,
          paymentStatus: visit.paymentStatus,
          depositAmount: visit.depositAmount,
          manageUrl,
          emailSubject,
          emailBody,
          emailHtml,
        },
      );
    } catch {
      this.logger.error(
        'Notification failed for appointment ' + visit._id.toString(),
      );
    }
  }
}
