# Deskflow — Product Features & Roadmap

Deskflow is a multi-tenant appointment booking and lead-automation platform for local businesses (clinics, salons, spas, studios, and home-service teams), combining a **Next.js** frontend, **NestJS + MongoDB** core API, and **n8n** workflow automation.

---

## Phase 1: Core MVP (Booking, Leads & n8n Automation)

### 1.1 Multi-Tenant Auth & Business Workspace
- Business owner registration and login (JWT authentication + tenant isolation via `businessId`).
- Business profile setup: name, unique URL slug (`/[businessSlug]`), timezone, contact phone/email, and weekly working hours.
- Per-business n8n webhook configuration (`leadCreatedUrl`, `appointmentBookedUrl`, `appointmentStatusChangedUrl`).

### 1.2 Service Catalog (Fresha-Style)
- Create, edit, and toggle active services.
- Configure service duration (`durationMinutes`), prep/cleanup buffer (`bufferMinutes`), price, and description.

### 1.3 Online Appointment Booking (Cal.com-Style)
- Public customer booking page (`/[businessSlug]/book`) with no customer login required.
- Dynamic slot availability engine based on business working hours, timezone, service duration, buffer time, and existing appointments.
- Double-booking prevention using MongoDB overlap checks.
- Appointment status lifecycle: `pending` → `confirmed` → `completed` / `cancelled` / `no_show`.

### 1.4 Lead Capture & Pipeline CRM
- Public lead/quote capture form (`/[businessSlug]/contact`).
- Multi-source lead tracking (`website_form`, `missed_call`, `instagram`, `google`, `other`).
- Pipeline stages: `new` → `contacted` → `qualified` → `booked` → `lost`.
- Convert a qualified lead into a scheduled appointment.

### 1.5 n8n Automation Bridge & Logs
- Signed outgoing webhooks (`X-Deskflow-Signature` HMAC-SHA256) on `lead.created`, `appointment.booked`, and `appointment.status_changed`.
- Starter n8n workflows:
  1. **Instant Lead Follow-Up:** Auto-send SMS/WhatsApp/Email with a direct booking link within seconds of a new lead.
  2. **Appointment Reminders:** 24-hour and 1-hour reminders before the scheduled visit.
  3. **Post-Visit Review Request:** Triggered when an appointment is marked `completed`.
- API-key-protected callback endpoint (`/api/automation/callbacks`) so n8n can update lead statuses and record delivery logs.
- Automation Logs view in the dashboard showing sent, failed, and callback events.

### 1.6 Business Owner Dashboard
- Overview page: today's appointments, new leads awaiting action, and recent automation logs.
- Calendar & appointment list with quick status actions.
- Leads pipeline view, services manager, and business settings.

---

## Phase 2: Staff Scheduling, Calendar Sync & Payments

### 2.1 Staff & Resource Management
- Add multiple staff members (stylists, doctors, technicians) per business.
- Per-staff working hours, assigned services, and individual calendars.
- Customer choice ("Pick a specialist") or automatic round-robin assignment.

### 2.2 Two-Way Calendar Sync
- Google Calendar and Outlook Calendar integration via OAuth / n8n.
- Automatically block Deskflow booking slots when external calendar events overlap.
- Push confirmed Deskflow appointments to staff calendars in real time.

### 2.3 Deposits, Payments & Cancellation Policies
- Stripe integration for upfront booking deposits or full payments.
- Configurable cancellation/reschedule window (e.g., free reschedule up to 12 hours before visit).
- Automated receipt and refund handling.

### 2.4 Customer Self-Service Links
- Magic links in SMS/email confirmations so customers can confirm, reschedule, or cancel without calling the front desk.

---

## Phase 3: Omnichannel Lead Capture & AI Workflows

### 3.1 Missed-Call Text-Back
- Twilio voice webhook integration via n8n: when a local business misses a phone call, automatically send an SMS with the business's booking link.

### 3.2 Social & Messaging Channels
- Capture leads from WhatsApp Business, Instagram DMs, and Facebook Lead Ads directly into the Deskflow Leads pipeline via n8n.
- Unified conversation timeline on each lead/customer profile.

### 3.3 Embeddable Booking & Lead Widget
- Lightweight `<script>` / iframe widget businesses can drop into WordPress, Webflow, Wix, or custom sites.

### 3.4 AI Qualification & Smart Replies (via n8n AI Agent)
- Optional n8n AI agent workflow to answer common service/pricing questions over SMS/WhatsApp and guide leads to open booking slots.

---

## Phase 4: Multi-Location, Analytics & SaaS Scale

### 4.1 Multi-Location & Team Roles
- Support franchises or businesses with multiple branches under one owner account.
- Role-based access control (`owner`, `manager`, `staff`).

### 4.2 Analytics & Reporting
- Conversion rates (leads → booked appointments).
- No-show rate tracking and reminder impact.
- Revenue by service, staff utilization, and peak booking hours.

### 4.3 SaaS Billing & White-Labeling
- Subscription plans and usage limits (bookings, active workflows, team seats) via Stripe Billing.
- Custom domains (`book.yourbusiness.com`) for public booking pages.

---

## Architecture Responsibility Split

| Layer | Technology | Owns |
| :--- | :--- | :--- |
| **Frontend** | Next.js, shadcn/ui, Sonner | Landing page, public booking/contact pages, business dashboard |
| **Core API** | NestJS, TypeScript | Auth, multi-tenancy, slot engine, double-booking prevention, webhook signing |
| **Database** | MongoDB, Mongoose | Businesses, services, appointments, leads, automation logs |
| **Automation** | n8n (self-hosted) | SMS/WhatsApp/Email delivery, timed reminders, calendar sync, review requests |
