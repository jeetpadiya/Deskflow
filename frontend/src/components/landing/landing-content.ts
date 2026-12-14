export const HERO_COPY = {
  headlineLines: ["Fill your calendar", "without chasing leads"],
  subheadline:
    "Deskflow gives local clinics, salons, and home service teams a fast booking page paired with automated n8n follow up.",
  ctaLabel: "Start free trial",
  proofLine: "14 day free trial · No card required · Self hosted n8n ready",
};

export const TAGLINE_LINES = [
  "Every missed inquiry costs a local business.",
  "Deskflow answers in seconds and books the slot.",
];

export const BENEFITS = [
  {
    title: "Conflict free slot engine",
    detail:
      "Set working hours, service durations, and buffer times once so customers never double book your team.",
  },
  {
    title: "Service menu customers understand",
    detail:
      "Show clear prices, durations, and staff availability on one mobile friendly booking link.",
  },
  {
    title: "Instant n8n lead follow up",
    detail:
      "Every form submission fires a signed webhook to n8n so SMS and email replies go out in under 47 seconds.",
  },
  {
    title: "Automated visit reminders",
    detail:
      "Send 24 hour and 1 hour confirmation nudges plus post visit review requests without manual texting.",
  },
];

export const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Publish your booking link",
    detail:
      "Add your services, prices, and weekly hours to launch a clean booking page at your custom slug.",
  },
  {
    step: "02",
    title: "Connect your n8n webhooks",
    detail:
      "Paste your n8n webhook URLs for new leads, confirmed bookings, and completed appointments.",
  },
  {
    step: "03",
    title: "Track every booking and message",
    detail:
      "Watch leads move from new inquiry to confirmed visit while n8n logs every sent message back to your dashboard.",
  },
];

export const PROOF_CARDS = [
  {
    business: "Harbor Dental Studio",
    category: "Dental clinic",
    quote:
      "Patients book hygiene visits at night and our n8n workflow sends the intake form before morning.",
    person: "Dr. Elena Morales",
    metric: "38.4% fewer missed visits",
  },
  {
    business: "Cedar Wellness Clinic",
    category: "Massage and therapy",
    quote:
      "Replacing three separate tools with one booking link and automated SMS reminders saved 6.5 hours every week.",
    person: "Marcus Reid",
    metric: "47 sec average first reply",
  },
  {
    business: "Northside Home Care",
    category: "HVAC and plumbing",
    quote:
      "Every website quote request triggers an instant text with our next open arrival window.",
    person: "Priya Nair",
    metric: "94.2% reminder open rate",
  },
];

export const FAQ_ITEMS = [
  {
    question: "How does Deskflow work with n8n?",
    answer:
      "Whenever a customer submits a lead form, books an appointment, or changes a booking status, Deskflow sends a signed webhook to your n8n instance. Your n8n workflow can then send SMS via Twilio, WhatsApp messages, emails, or sync Google Calendar.",
  },
  {
    question: "Can I prevent double bookings across services?",
    answer:
      "Yes. Deskflow calculates open slots from your working hours, service duration, and buffer time, then checks MongoDB before confirming any appointment.",
  },
  {
    question: "Do my customers need to create an account to book?",
    answer:
      "No. Customers open your public booking page, choose a service, pick an open time slot, and confirm with their name, email, and phone number.",
  },
  {
    question: "Can n8n update lead status back inside Deskflow?",
    answer:
      "Yes. Deskflow provides an API key protected callback endpoint so your n8n workflows can log delivered messages and update lead pipeline stages.",
  },
  {
    question: "Is Deskflow suitable for multiple business locations?",
    answer:
      "Yes. Each business workspace has its own slug, timezone, working hours, service catalog, and n8n webhook configuration.",
  },
  {
    question: "What happens after the 14 day free trial?",
    answer:
      "You can pick a plan or export your appointment and lead records anytime. No credit card is required to start your trial.",
  },
];
