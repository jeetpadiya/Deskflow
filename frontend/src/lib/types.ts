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

export interface Business {
  _id: string;
  name: string;
  slug: string;
  timezone: string;
  phone?: string;
  email?: string;
  workingHours: WorkingHour[];
  n8nWebhooks?: N8nWebhooks;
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
  isActive: boolean;
}

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show";

export interface AppointmentItem {
  _id: string;
  businessId: string;
  serviceId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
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
