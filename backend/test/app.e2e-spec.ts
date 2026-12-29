import { DashboardModule } from '../src/dashboard/dashboard.module.js';
import { createHmac, randomUUID } from 'node:crypto';
import {
  ServiceUnavailableException,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { JwtService } from '@nestjs/jwt';
import { ACCESS_TOKEN_COOKIE } from '../src/auth/jwt-cookie.guard.js';
import { ConfigModule } from '@nestjs/config';
import {
  getConnectionToken,
  getModelToken,
  MongooseModule,
} from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { type Model, type Connection, Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppointmentsModule } from '../src/appointments/appointments.module.js';
import { Appointment } from '../src/appointments/schemas/appointment.schema.js';
import { SchedulingService } from '../src/appointments/scheduling.service.js';
import { DepositsService } from '../src/appointments/deposits.service.js';
import { PaymentsService } from '../src/payments/payments.service.js';
import { AutomationService } from '../src/automation/automation.service.js';

// Deliberately never load .env or connect to the configured Deskflow database.
const port = Number(process.env.DESKFLOW_TEST_MONGO_PORT);
describe.skipIf(!port)('Booking on a local MongoDB replica set', () => {
  let app: INestApplication<App>;
  let visits: Model<Appointment>;
  let provider: PaymentsService;
  let ownerCookie: string;
  let businessId: string, serviceId: string, staffId: string;
  const notify = vi.fn();
  const secret = randomUUID();
  const dbName = 'deskflow_test_' + randomUUID().replaceAll('-', '');
  const date = '2099-06-15';
  const time = (hhmm: string) => date + 'T' + hhmm + ':00.000Z';
  const booking = (start = '03:30') => ({
    businessId,
    serviceId,
    startTime: time(start),
    customerName: 'Sample',
    customerEmail: 'customer@example.com',
    customerPhone: '+919999999999',
  });
  const post = (start?: string) =>
    request(app.getHttpServer()).post('/appointments').send(booking(start));
  const model = (name: string) => app.get<Model<any>>(getModelToken(name));
  const deposit = async () => {
    await model('Service')
      .updateOne({ _id: serviceId }, { $set: { depositAmount: 25 } })
      .exec();
    vi.spyOn(provider, 'getKeyId').mockReturnValue('test');
    return vi.spyOn(provider, 'createOrder').mockResolvedValue({
      id: 'order_Test123',
      amount: 2500,
      currency: 'INR',
    });
  };
  const capture = (amount = 2500) => {
    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_Test123',
            order_id: 'order_Test123',
            amount,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    return request(app.getHttpServer())
      .post('/appointments/razorpay/webhook')
      .set('Content-Type', 'application/json')
      .set(
        'X-Razorpay-Signature',
        createHmac('sha256', secret).update(payload).digest('hex'),
      )
      .send(payload);
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          skipProcessEnv: true,
          load: [
            () => ({
              NODE_ENV: 'test',
              JWT_SECRET_KEY: secret,
              RAZORPAY_WEBHOOK_SECRET: secret,
              RAZORPAY_KEY_SECRET: secret,
            }),
          ],
        }),
        MongooseModule.forRoot('mongodb://127.0.0.1:' + port + '/' + dbName, {
          retryAttempts: 1,
          serverSelectionTimeoutMS: 3000,
        }),
        DashboardModule,
        AppointmentsModule,
      ],
    }).compile();
    app = module.createNestApplication({ rawBody: true });
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    provider = app.get(PaymentsService);
    visits = model('Appointment');
    await Promise.all(
      Object.values(app.get<Connection>(getConnectionToken()).models).map((m) =>
        m.init(),
      ),
    );
  }, 15000);
  afterAll(async () => {
    if (!app) return;
    const db = app.get<Connection>(getConnectionToken());
    try {
      if (db.name === dbName) await db.dropDatabase();
    } finally {
      await app.close();
    }
  });
  beforeEach(async () => {
    vi.restoreAllMocks();
    notify.mockClear();
    vi.spyOn(app.get(AutomationService), 'dispatchEvent').mockImplementation(
      notify,
    );
    const owner = await model('User').create({
      name: 'Owner',
      businessName: 'Test',
      email: randomUUID() + '@example.com',
      passwordHash: 'unused',
    });
    ownerCookie =
      ACCESS_TOKEN_COOKIE +
      '=' +
      app
        .get(JwtService)
        .sign({ sub: owner._id.toString(), tokenType: 'access' }, { secret });
    const business = await model('Business').create({
      name: 'Test',
      slug: randomUUID(),
      ownerId: owner._id,
      timezone: 'Asia/Kolkata',
      workingHours: [
        {
          dayOfWeek: new Date(date).getUTCDay(),
          openTime: '09:00',
          closeTime: '13:00',
        },
      ],
    });
    businessId = business._id.toString();
    serviceId = (
      await model('Service').create({
        businessId,
        name: 'Consultation',
        durationMinutes: 20,
        bufferMinutes: 10,
        price: 100,
      })
    )._id.toString();
    staffId = (
      await model('Staff').create({ businessId, name: 'Helen' })
    )._id.toString();
  });
  afterEach(async () => {
    await visits.deleteMany({ businessId }).exec();
  });
  it('serializes simultaneous requests for one slot and emits one confirmation', async () => {
    const results = await Promise.all([post(), post(), post(), post()]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      201, 409, 409, 409,
    ]);
    expect(await visits.countDocuments({ businessId })).toBe(1);
    expect(notify).toHaveBeenCalledOnce();
    const receipt = results.find((r) => r.status === 201)!.body;
    expect(receipt).not.toHaveProperty('customerEmail');
    const { body } = await request(app.getHttpServer())
      .get('/appointments/manage/' + receipt.manageToken)
      .expect(200);
    expect(body.serviceId.name).toBe('Consultation');
    expect(body).not.toHaveProperty('manageToken');
    expect(body).not.toHaveProperty('customerPhone');
    expect(body.staffId.name).toBe('Helen');
    // Even a stale cross-tenant reference must not populate another business's data.
    const foreignService = await model('Service').create({
      businessId: new Types.ObjectId(),
      name: 'Other',
      durationMinutes: 20,
      price: 200,
    });
    await visits.updateOne(
      { _id: receipt._id },
      { $set: { serviceId: foreignService._id } },
    );
    const changed = await request(app.getHttpServer())
      .get('/appointments/manage/' + receipt.manageToken)
      .expect(200);
    expect(changed.body.serviceId).toBeNull();
  });
  it('uses local hours, buffers and calendar blocks for booking and rescheduling', async () => {
    const schedule = app.get(SchedulingService);
    const slots = await schedule.available(businessId, serviceId, date);
    expect(slots[0].startTime.toISOString()).toBe(time('03:30'));
    expect(slots).toHaveLength(8);
    await post('03:00').expect(409);
    await post('03:50').expect(409);
    const { body } = await post().expect(201);
    await schedule.upsertExternalBlock({
      businessId,
      staffId,
      externalEventId: 'block',
      startTime: time('04:20'),
      endTime: time('04:30'),
    });
    await post('04:00').expect(409);
    const move = (start: string) =>
      request(app.getHttpServer())
        .patch('/appointments/manage/' + body.manageToken + '/reschedule')
        .send({ startTime: time(start) });
    await move('04:00').expect(409);
    await move('04:30').expect(200);
    await post().expect(201);
  });
  it('lets automatic assignment use a different free staff member', async () => {
    const second = await model('Staff').create({ businessId, name: 'Sam' });
    await app.get(SchedulingService).upsertExternalBlock({
      businessId,
      staffId,
      externalEventId: 'block',
      startTime: time('03:30'),
      endTime: time('04:00'),
    });
    await post().expect(201);
    expect(String((await visits.findOne({ businessId }))?.staffId)).toBe(
      String(second._id),
    );
  });
  it('releases a failed order and an expired hold, then refunds a late capture once', async () => {
    const order = await deposit();
    order.mockRejectedValueOnce(
      new ServiceUnavailableException('test failure'),
    );
    await post().expect(503);
    const { body } = await post().expect(201);
    await request(app.getHttpServer())
      .patch('/appointments/manage/' + body.manageToken + '/reschedule')
      .send({ startTime: time('04:00') })
      .expect(409);
    await visits.updateOne(
      { _id: body.appointment._id },
      { $set: { holdExpiresAt: new Date(0) } },
    );
    await model('Service').updateOne(
      { _id: serviceId },
      { $set: { depositAmount: 0 } },
    );
    await post().expect(201);
    const refund = vi.spyOn(provider, 'refundPayment').mockResolvedValue({
      id: 'rfnd_test',
      payment_id: 'pay_Test123',
      status: 'processed',
      amount: 2500,
    });
    await capture().expect(200);
    await capture().expect(200);
    expect(refund).toHaveBeenCalledOnce();
    expect((await visits.findById(body.appointment._id))?.paymentStatus).toBe(
      'refunded',
    );
    expect(
      await visits.countDocuments({ businessId, status: 'confirmed' }),
    ).toBe(1);
  });
  it('checks webhook authenticity, deduplicates captures and releases a paid visit once', async () => {
    await deposit();
    const { body } = await post().expect(201);
    await request(app.getHttpServer())
      .post('/appointments/razorpay/webhook')
      .send({})
      .expect(401);
    await capture(10).expect(400);
    await Promise.all([capture().expect(200), capture().expect(200)]);
    expect(notify).toHaveBeenCalledOnce();
    const refund = vi.spyOn(provider, 'refundPayment').mockResolvedValue({
      id: 'rfnd_test',
      payment_id: 'pay_Test123',
      status: 'processed',
      amount: 2500,
    });
    const cancel = () =>
      request(app.getHttpServer()).patch(
        '/appointments/manage/' + body.manageToken + '/cancel',
      );
    await cancel().expect(200);
    await cancel().expect(200);
    await capture().expect(200);
    expect(refund).toHaveBeenCalledOnce();
    expect((await visits.findById(body.appointment._id))?.status).toBe(
      'cancelled',
    );
  });
  it('retries a lost refund response using the same reference and polls the resulting refund', async () => {
    await deposit();
    const { body } = await post().expect(201);
    await capture().expect(200);
    const pending = {
      id: 'rfnd_test',
      payment_id: 'pay_Test123',
      status: 'pending',
      amount: 2500,
    };
    const refund = vi
      .spyOn(provider, 'refundPayment')
      .mockRejectedValueOnce(new Error('Timeout'))
      .mockResolvedValue(pending);
    const poll = vi
      .spyOn(provider, 'refund')
      .mockResolvedValue({ ...pending, status: 'processed' });
    await request(app.getHttpServer())
      .patch('/appointments/manage/' + body.manageToken + '/cancel')
      .expect(200);
    const retry = async () => {
      await visits.updateOne(
        { _id: body.appointment._id },
        { $set: { reconcileAt: new Date(0) } },
      );
      await app.get(DepositsService).reconcile();
    };
    await retry();
    expect(refund).toHaveBeenCalledTimes(2);
    expect(refund.mock.calls[0]).toEqual(refund.mock.calls[1]);
    await retry();
    expect(poll).toHaveBeenCalledWith(pending.id);
    expect((await visits.findById(body.appointment._id))?.paymentStatus).toBe(
      'refunded',
    );
  });
  it('verifies signed checkout against the provider and stops retrying a rejected refund', async () => {
    await deposit();
    const { body } = await post().expect(201);
    const appointmentId = body.appointment._id;
    const payment = {
      id: 'pay_Test123',
      order_id: 'order_Test123',
      amount: 2500,
      currency: 'INR',
      status: 'captured',
    };
    const fetchPayment = vi
      .spyOn(provider, 'payment')
      .mockResolvedValue(payment);
    const verify = (signature: string) =>
      request(app.getHttpServer()).post('/appointments/verify-payment').send({
        appointmentId,
        razorpayPaymentId: payment.id,
        razorpayOrderId: payment.order_id,
        razorpaySignature: signature,
      });
    await verify('0'.repeat(64)).expect(400);
    expect(fetchPayment).not.toHaveBeenCalled();
    const signature = createHmac('sha256', secret)
      .update(payment.order_id + '|' + payment.id)
      .digest('hex');
    fetchPayment.mockResolvedValueOnce({ ...payment, status: 'authorized' });
    await verify(signature).expect(409);
    await verify(signature).expect(201);
    await capture().expect(200);
    expect(notify).toHaveBeenCalledOnce();
    const refund = vi.spyOn(provider, 'refundPayment').mockResolvedValue({
      id: 'rfnd_test',
      payment_id: payment.id,
      status: 'failed',
      amount: payment.amount,
    });
    const cancel = () =>
      request(app.getHttpServer()).patch(
        '/appointments/manage/' + body.manageToken + '/cancel',
      );
    const response = await cancel().expect(200);
    expect(response.body.paymentStatus).toBe('refund_failed');
    await cancel().expect(200);
    expect(refund).toHaveBeenCalledOnce();
    expect((await visits.findById(appointmentId))?.reconcileAt).toBeUndefined();
  });
  it('paginates scoped history while keeping the time range and hiding private fields', async () => {
    await post().expect(201);
    await post('04:00').expect(201);
    await post('04:30').expect(201);
    const list = (params: Record<string, string> = {}) =>
      request(app.getHttpServer())
        .get('/appointments')
        .set('Cookie', ownerCookie)
        .query({
          businessId,
          limit: 1,
          q: 'SaM',
          from: time('03:30'),
          to: time('04:30'),
          status: 'confirmed',
          ...params,
        });
    await list({ businessId: new Types.ObjectId().toString() }).expect(404);
    const literal = await list({ q: '.*' }).expect(200);
    expect(literal.body).toEqual([]);
    const first = await list().expect(200);
    expect(first.body).toHaveLength(1);
    expect(first.body[0].startTime).toBe(time('03:30'));
    expect(first.body[0]).not.toHaveProperty('manageToken');
    expect(first.headers['x-next-cursor']).toBeTruthy();
    const second = await list({
      cursor: first.headers['x-next-cursor'],
    }).expect(200);
    expect(second.body).toHaveLength(1);
    expect(second.body[0].startTime).toBe(time('04:00'));
    expect(second.headers['x-next-cursor']).toBeUndefined();
  });
  it('summarizes a business without exposing other staff or lead totals to an employee', async () => {
    await post().expect(201);
    await model('Lead').create({
      businessId,
      name: 'Sample',
      email: 'lead@example.com',
    });
    await model('Lead').create({
      businessId: new Types.ObjectId(),
      name: 'Other',
      email: 'other@example.com',
    });
    await model('Staff').updateOne(
      { _id: staffId },
      { $set: { email: 'staff@example.com', inviteStatus: 'accepted' } },
    );
    const employee = await model('User').create({
      businessId,
      staffId,
      role: 'staff',
      name: 'Staff',
      email: 'staff@example.com',
      businessName: 'Test',
      passwordHash: 'unused',
    });
    const cookie =
      ACCESS_TOKEN_COOKIE +
      '=' +
      app
        .get(JwtService)
        .sign(
          { sub: employee._id.toString(), tokenType: 'access' },
          { secret },
        );
    const other = await model('Staff').create({ businessId, name: 'Sam' });
    await request(app.getHttpServer())
      .post('/appointments')
      .send({ ...booking(), staffId: other._id.toString() })
      .expect(201);
    const summary = (auth: string) =>
      request(app.getHttpServer())
        .get('/dashboard/summary')
        .set('Cookie', auth)
        .query({ businessId });
    const result = await summary(ownerCookie).expect(200);
    expect(result.body.appointments).toMatchObject({
      total: 2,
      status: { confirmed: 2 },
      service: { [serviceId]: 2 },
    });
    expect(result.body.leads.total).toBe(1);
    expect(Object.values(result.body.leads.daily)).toEqual([1]);
    const staffView = await summary(cookie).expect(200);
    expect(staffView.body).toEqual({ appointments: { total: 1 } });
  });

  it('recovers a missed checkout callback without double confirmation', async () => {
    await deposit();
    const { body } = await post().expect(201);
    await visits.updateOne(
      { _id: body.appointment._id },
      { $set: { reconcileAt: new Date(0) } },
    );
    vi.spyOn(provider, 'paymentsForOrder').mockResolvedValue([
      {
        id: 'pay_Test123',
        order_id: 'order_Test123',
        amount: 2500,
        currency: 'INR',
        status: 'captured',
      },
    ]);
    await app.get(DepositsService).reconcile();
    await capture().expect(200);
    expect(notify).toHaveBeenCalledOnce();
    expect((await visits.findById(body.appointment._id))?.paymentStatus).toBe(
      'paid',
    );
  });
});
