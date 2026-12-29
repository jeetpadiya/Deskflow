export interface WorkingHour {
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface N8nWebhooks {
  leadCreatedUrl?: string;
  appointmentBookedUrl?: string;
  appointmentStatusChangedUrl?: string;
}

export interface StatusEmailTemplate {
  subject: string;
  body: string;
}

export interface EmailTemplatesConfig {
  confirmed?: StatusEmailTemplate;
  completed?: StatusEmailTemplate;
  cancelled?: StatusEmailTemplate;
  no_show?: StatusEmailTemplate;
}

export interface Business {
  _id: string;
  name: string;
  slug: string;
  timezone: string;
  phone?: string;
  email?: string;
  workingHours: WorkingHour[];
  n8nWebhooks?: N8nWebhooks;
  cancellationWindowHours?: number;
  theme?: "dark" | "light" | "system";
  emailTemplates?: EmailTemplatesConfig;
  isActive: boolean;
}

export interface ServiceItem {
  _id: string;
  businessId: string;
  name: string;
  description?: string;
  durationMinutes: number;
  bufferMinutes: number;
  price: number;
  depositAmount?: number;
  isActive: boolean;
}

export type AppointmentStatus =
  "pending" | "confirmed" | "completed" | "cancelled" | "no_show";

export interface PopulatedServiceRef {
  _id: string;
  name: string;
  durationMinutes: number;
  price: number;
}

export interface StaffItem {
  _id: string;
  businessId: string;
  name: string;
  roleTitle?: string;
  email?: string;
  serviceIds: string[];
  isActive: boolean;
  inviteStatus?: "none" | "pending" | "accepted";
}

export interface PopulatedStaffRef {
  _id: string;
  name: string;
  roleTitle?: string;
}

export interface AppointmentItem {
  _id: string;
  businessId: string;
  serviceId: string | PopulatedServiceRef;
  staffId?: string | PopulatedStaffRef;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  paymentStatus?:
    | "none"
    | "pending"
    | "paid"
    | "refund_pending"
    | "refund_failed"
    | "refunded"
    | "expired";
  depositAmount?: number;
  notes?: string;
}

export type LeadStatus = "new" | "contacted" | "qualified" | "booked" | "lost";

export interface LeadItem {
  _id: string;
  businessId: string;
  name: string;
  email?: string;
  phone?: string;
  source: string;
  status: LeadStatus;
  message?: string;
  createdAt?: string;
}

export interface AutomationLogItem {
  _id: string;
  businessId: string;
  event: string;
  targetUrl?: string;
  status: "sent" | "failed" | "callback_received";
  responseCode?: number;
  errorMessage?: string;
  createdAt?: string;
}

export interface HistorySummary {
  total: number;
  status: Record<string, number>;
  daily: Record<string, number>;
  service: Record<string, number>;
}

export type DashboardSummary =
  | { appointments: HistorySummary; leads: HistorySummary; logs: number }
  | { appointments: { total: number }; leads?: never; logs?: never };
