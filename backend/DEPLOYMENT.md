# Deskflow backend rollout

## Before switching traffic

1. Install the locked dependencies with `npm ci` in `backend` and run `npm run build`. Deploy the matching frontend with the API. It uses the new summary endpoint, paging headers and payment states.
2. Set `MONGODB_URI` to a MongoDB replica set or a sharded cluster with transaction support. The API selects the `deskflow` database. Standalone MongoDB cannot run the booking, rescheduling and calendar upsert transactions. Stop older API writers before serving new bookings.
3. Back up the database and check for duplicate or explicitly null Razorpay order and payment IDs. Resolve those records against provider data before creating the new sparse unique indexes on `appointments.razorpayOrderId` and `appointments.razorpayPaymentId`. Verify that all schema indexes were built, especially if automatic index creation is disabled.
4. Review existing pending deposits before starting the API. A worker assigns a ten-minute grace period to pending orders without an expiry and checks for captured payments. Unsettled holds are then released. Check earlier timezone settings against IANA names such as `Asia/Kolkata`. Existing appointment instants stay unchanged.
5. Resend outstanding staff invitations created before this release. New links expire after 72 hours. Review access to historical automation logs separately. New records omit payloads and destinations. This release leaves historical stored data intact.

## Runtime settings

| Setting | Use |
| --- | --- |
| `NODE_ENV=production`, `JWT_SECRET_KEY`, `CLOUDFLARE_SECRET_KEY` | Enable secure cookies and provide signing and Turnstile secrets. Serve the frontend and API over HTTPS. |
| `FRONTEND_URL`, `CORS_ORIGIN` | Set the public frontend origin for management and invite links. Separate multiple CORS origins with commas. |
| `TRUSTED_PROXY_ADDRESSES` | Only list the IPs or networks of trusted reverse proxies that sanitize forwarded client addresses. This includes the Next.js rewrite proxy where applicable. By default the API counts the direct peer. |
| `N8N_WEBHOOK_BASE_URL`, `N8N_ALLOWED_WEBHOOK_BASES` | Use the trusted n8n webhook base path. Additional trusted bases are comma separated. Destinations must match a configured origin and sit beneath its path. Redirects are blocked. |
| `N8N_WEBHOOK_SECRET`, `N8N_CALLBACK_API_KEY` | Use separate secrets for signing outgoing events and authenticating trusted n8n callbacks. Treat management and invitation URLs as private in downstream logs. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Configure the correct mode and a separate webhook secret before accepting deposits. |
| `BOOKING_HOLD_MINUTES` | Set a whole number from 1 to 60. The default is 10. A hold expires no later than the appointment start. |

Rate limits are per IP and route, in memory per API process. For multiple workers, enforce shared limits at the ingress as well. Keep tokens, query strings containing customer searches, and cookies out of request logs.

## Payments and scheduling

Register `POST /api/appointments/razorpay/webhook` on the public API for `payment.captured` and `order.paid`. Enable automatic capture for this checkout flow and preserve the original request bytes through the proxy. See [Razorpay webhook validation and testing](https://razorpay.com/docs/webhooks/validate-test/). In test mode, check a signed checkout, a duplicate callback, an abandoned checkout and a refund before switching to live payments.

The API confirms a deposit after matching a captured INR payment with the saved order and amount. Late captures for released slots trigger a refund. A worker runs every 30 seconds, claims up to 25 due records per pass and checks expired orders for delayed captures for about a day. Keep webhooks enabled for later events. Monitor overdue `reconcileAt` values and provider failures.

Customers can reschedule settled, confirmed visits until the business cancellation cutoff. Cancellation at or before that cutoff refunds a paid deposit. Later cancellations retain the deposit. The same refund rule applies to dashboard cancellations. A `refund_pending` record retries with the same reference or polls an existing refund. A provider-reported `refund_failed` requires manual review against the provider record before any further action.

Booking and rescheduling use the business timezone and require the full service and buffer to fit opening hours. Each eligible active staff member supplies one slot of capacity. With no staff records, the business has one shared slot. Customer notifications are best effort after the database commit. Monitor failed automation deliveries.

## Dashboard API

Authenticated requests to `GET /api/appointments`, `GET /api/leads` and `GET /api/automation/logs` require `businessId`. Each returns an array of up to 100 records by default. Set `limit` from 1 to 200 and pass `X-Next-Cursor` back as `cursor` with unchanged filters. An absent cursor means the last page.

Optional filters include `status`, inclusive `from` and exclusive `to` as ISO timestamps with UTC or an explicit offset. Appointment filters apply to start time. Leads and logs use creation time. Appointments and leads support literal, case-insensitive contact search via `q` up to 100 characters.

`GET /api/dashboard/summary?businessId=…` returns owner totals, status and service counts, and seven days of business-local activity. Staff receive their own appointment count only.

## Verification

Run `npm test`, `npm run lint` and `npm run build` in `backend`. For the database suite, start an isolated, initialized local MongoDB replica set and run `DESKFLOW_TEST_MONGO_PORT=37819 npm run test:e2e` with its actual loopback port. The suite uses a randomly named temporary database, drops it on completion and mocks payment and automation providers. Without the port, the database suite is skipped.
