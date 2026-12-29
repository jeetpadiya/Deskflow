import { DashboardModule } from '../dashboard/dashboard.module.js';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { model, Types } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { AutomationService } from '../automation/automation.service.js';
import { ApiLimitsModule } from '../common/api-limits.module.js';
import { LeadsModule } from '../leads/leads.module.js';
import { AppointmentSchema } from '../appointments/schemas/appointment.schema.js';
import { ownedResource, referenceFilter } from './tenant-access.js';
import { StaffSchema } from '../staff/schemas/staff.schema.js';
import { ACCESS_TOKEN_COOKIE } from './jwt-cookie.guard.js';

const ownerId = '1'.repeat(24);
const staffUserId = '2'.repeat(24);
const staffId = '3'.repeat(24);
const businessId = '4'.repeat(24);
const secondBusiness = '5'.repeat(24);
const foreignBusiness = '6'.repeat(24);
const recordId = '7'.repeat(24);
const employee = {
  _id: staffUserId,
  role: 'staff',
  email: 'staff@example.com',
  businessId,
  staffId,
};

function query<T>(value: T) {
  return {
    select: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    exec: vi.fn().mockResolvedValue(value),
  };
}

// Run the real HTTP, validation and authorization layers with isolated model queries.
describe('Tenant authorization', () => {
  let app: INestApplication<App>;
  let owner: string;
  let staff: string;
  const dispatch = vi.fn();
  const users = { findById: vi.fn(), exists: vi.fn(), create: vi.fn() };
  const businesses = { distinct: vi.fn(), findOne: vi.fn(), findById: vi.fn() };
  const members = {
    exists: vi.fn(),
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findOneAndDelete: vi.fn(),
    updateOne: vi.fn(),
  };
  const services = {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findOneAndDelete: vi.fn(),
    countDocuments: vi.fn(),
  };
  const appointments = {
    findOne: vi.fn(),
    find: vi.fn(),
    findOneAndUpdate: vi.fn(),
  };
  const leads = { find: vi.fn(), findOneAndUpdate: vi.fn() };
  const logs = { find: vi.fn() };

  beforeAll(async () => {
    const builder = Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          skipProcessEnv: true,
          isGlobal: true,
          load: [
            () => ({
              JWT_SECRET_KEY: 'isolated-test-secret-for-tenant-authorization',
            }),
          ],
        }),
        DashboardModule,
        AppointmentsModule,
        LeadsModule,
        ApiLimitsModule,
      ],
    });
    for (const [name, model] of Object.entries({
      User: users,
      Business: businesses,
      Staff: members,
      Service: services,
      Appointment: appointments,
      Lead: leads,
      AutomationLog: logs,
      CalendarBlock: {},
    })) {
      builder.overrideProvider(getModelToken(name)).useValue(model);
    }
    const module = await builder.compile();
    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    const cookie = (sub: string) =>
      ACCESS_TOKEN_COOKIE +
      '=' +
      app.get(JwtService).sign({
        sub,
        role: 'owner',
        tokenType: 'access',
      });
    owner = cookie(ownerId);
    // Deliberately stale role claim. The stored role must take precedence.
    staff = cookie(staffUserId);
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await app?.close();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(app.get(AutomationService), 'dispatchEvent').mockImplementation(
      dispatch,
    );
    users.findById.mockImplementation((id: string) =>
      query(id === ownerId ? { _id: ownerId, role: 'owner' } : employee),
    );
    businesses.distinct.mockReturnValue(query([businessId, secondBusiness]));
    members.exists.mockReturnValue(query({ _id: staffId }));
  });

  it('matches both stored ID formats in a Mongoose write without adding foreign IDs', () => {
    const Appointment = model('TenantAppointmentTest', AppointmentSchema);
    const scope = ownedResource(
      { sub: ownerId, role: 'owner', businessIds: [businessId] },
      recordId,
    );
    const filter = Appointment.findOneAndUpdate(scope, {
      $set: { status: 'confirmed' },
    }).cast();
    expect(filter.businessId.$in).toEqual([
      businessId,
      new Types.ObjectId(businessId),
    ]);
    expect(filter._id).toEqual(new Types.ObjectId(recordId));
  });

  it('allows an owner to read their second business', async () => {
    leads.find.mockReturnValue(query([]));
    await request(app.getHttpServer())
      .get('/leads?businessId=' + secondBusiness)
      .set('Cookie', owner)
      .expect(200);
    expect(businesses.distinct).toHaveBeenCalledWith('_id', {
      ownerId: referenceFilter(ownerId),
    });
    expect(leads.find).toHaveBeenCalledWith({
      businessId: referenceFilter(secondBusiness),
    });
  });

  it('requires authentication for appointments', async () => {
    await request(app.getHttpServer())
      .get('/appointments?businessId=' + businessId)
      .expect(401);
  });

  it.each([
    'dashboard/summary',
    'appointments',
    'leads',
    'automation/logs',
    'staff',
    'services',
  ])('rejects foreign business reads on %s', async (path) => {
    await request(app.getHttpServer())
      .get('/' + path)
      .query({ businessId: foreignBusiness, includeInactive: 'true' })
      .set('Cookie', owner)
      .expect(404);
  });

  it.each(['services', 'staff'])(
    'requires a session for inactive %s',
    async (path) => {
      await request(app.getHttpServer())
        .get('/' + path)
        .query({ businessId, includeInactive: 'true' })
        .expect(401);
    },
  );

  it('rejects malformed or omitted workspace IDs', async () => {
    for (const url of [
      '/leads',
      '/leads?businessId=bad',
      '/appointments?businessId=',
    ]) {
      await request(app.getHttpServer())
        .get(url)
        .set('Cookie', owner)
        .expect(400);
    }
    expect(leads.find).not.toHaveBeenCalled();
    expect(appointments.find).not.toHaveBeenCalled();
  });

  it('only queries active public staff fields during booking', async () => {
    const result = query([]);
    members.find.mockReturnValue(result);
    await request(app.getHttpServer())
      .get('/staff')
      .query({ businessId })
      .expect(200);
    expect(members.find).toHaveBeenCalledWith({
      businessId: referenceFilter(businessId),
      isActive: true,
    });
    expect(result.select).toHaveBeenCalledWith(
      'businessId name roleTitle serviceIds isActive',
    );
  });

  it('keeps invitation tokens out of staff JSON even on creation or resend', () => {
    const Staff = model('StaffSerializationTest', StaffSchema);
    const member = new Staff({ name: 'Helen', inviteToken: 'private' });
    expect(member.toJSON()).not.toHaveProperty('inviteToken');
    expect(member.inviteToken).toBe('private');
  });

  it('keeps inactive records and private fields restricted to the owner', async () => {
    const result = query([]);
    members.find.mockReturnValue(result);
    await request(app.getHttpServer())
      .get('/staff')
      .query({ businessId, includeInactive: true })
      .set('Cookie', owner)
      .expect(200);
    expect(members.find).toHaveBeenCalledWith({
      businessId: referenceFilter(businessId),
    });
    expect(result.select).toHaveBeenCalledWith('-inviteToken');
    await request(app.getHttpServer())
      .get('/staff')
      .query({ businessId, includeInactive: true })
      .set('Cookie', staff)
      .expect(200);
    expect(members.find).toHaveBeenLastCalledWith({
      businessId: referenceFilter(businessId),
      isActive: true,
    });
  });

  it.each(['/businesses/slug/studio', '/businesses/' + businessId])(
    'limits public business fields on %s',
    async (path) => {
      const result = query({ name: 'Studio' });
      businesses.findOne.mockReturnValue(result);
      await request(app.getHttpServer()).get(path).expect(200);
      expect(result.select).toHaveBeenCalledWith(
        'name slug timezone workingHours cancellationWindowHours isActive',
      );
    },
  );

  it('denies owner actions when the current role is staff', async () => {
    await request(app.getHttpServer())
      .delete('/services/' + recordId)
      .set('Cookie', staff)
      .expect(403);
    expect(services.findOneAndDelete).not.toHaveBeenCalled();
  });

  it('denies inactive and incomplete memberships even with valid cookies', async () => {
    members.exists.mockReturnValue(query(null));
    await request(app.getHttpServer())
      .get('/appointments')
      .query({ businessId })
      .set('Cookie', staff)
      .expect(401);
    expect(members.exists).toHaveBeenCalledWith({
      _id: staffId,
      businessId: referenceFilter(businessId),
      isActive: true,
      email: employee.email,
      inviteStatus: 'accepted',
    });
    users.findById.mockReturnValue(query({ ...employee, staffId: undefined }));
    await request(app.getHttpServer())
      .get('/appointments')
      .query({ businessId })
      .set('Cookie', staff)
      .expect(401);
    expect(appointments.find).not.toHaveBeenCalled();
  });

  it('limits staff reads to their business and their own appointments', async () => {
    appointments.find.mockReturnValue(query([]));
    await request(app.getHttpServer())
      .get('/appointments')
      .query({ businessId: foreignBusiness })
      .set('Cookie', staff)
      .expect(404);
    await request(app.getHttpServer())
      .get('/appointments')
      .query({ businessId, staffId: recordId })
      .set('Cookie', staff)
      .expect(200);
    expect(appointments.find).toHaveBeenCalledExactlyOnceWith({
      businessId: referenceFilter(businessId),
      staffId: referenceFilter(staffId),
    });
  });

  it('scopes appointment updates to the staff assignment or owned businesses', async () => {
    appointments.findOne.mockReturnValue(query(null));
    for (const cookie of [staff, owner]) {
      await request(app.getHttpServer())
        .patch('/appointments/' + recordId + '/status')
        .send({ status: 'completed' })
        .set('Cookie', cookie)
        .expect(404);
    }
    expect(appointments.findOne.mock.calls.map(([filter]) => filter)).toEqual([
      {
        _id: recordId,
        businessId: referenceFilter(businessId),
        staffId: referenceFilter(staffId),
      },
      {
        _id: recordId,
        businessId: referenceFilter(businessId, secondBusiness),
      },
    ]);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('allows updates to assigned visits without revealing the management link', async () => {
    const visit = {
      _id: recordId,
      businessId,
      staffId,
      serviceId: recordId,
      startTime: new Date(),
      endTime: new Date(Date.now() + 1800000),
      status: 'completed',
      manageToken: 'private',
    };
    appointments.findOne
      .mockReturnValueOnce(
        query({
          ...visit,
          status: 'confirmed',
          paymentStatus: 'none',
          startTime: new Date(0),
        }),
      )
      .mockReturnValueOnce(query({ status: 'completed' }));
    appointments.findOneAndUpdate.mockReturnValue(
      query({ ...visit, toObject: () => ({ ...visit }) }),
    );
    businesses.findById.mockReturnValue(query({ name: 'Studio' }));
    services.findOne.mockReturnValue(query({ name: 'Visit' }));
    const { body } = await request(app.getHttpServer())
      .patch('/appointments/' + recordId + '/status')
      .send({ status: 'completed' })
      .set('Cookie', staff)
      .expect(200);
    expect(body.status).toBe('completed');
    expect(body).not.toHaveProperty('manageToken');
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('scopes staff, service and lead writes by the user’s businesses', async () => {
    const paths = [
      [
        'patch',
        '/leads/' + recordId + '/status',
        { status: 'qualified' },
        leads.findOneAndUpdate,
      ],
      ['patch', '/services/' + recordId, { name: 'Visit' }, services.findOne],
      ['delete', '/services/' + recordId, {}, services.findOneAndDelete],
      ['patch', '/staff/' + recordId, { name: 'Helen' }, members.findOne],
      ['delete', '/staff/' + recordId, {}, members.findOneAndDelete],
      [
        'post',
        '/staff/' + recordId + '/resend-invite',
        {},
        members.findOneAndUpdate,
      ],
    ] as const;
    for (const [method, path, body, operation] of paths) {
      operation.mockReturnValue(query(null));
      await request(app.getHttpServer())
        [method](path)
        .set('Cookie', owner)
        .send(body)
        .expect(404);
      expect(operation.mock.calls[0][0]).toMatchObject({
        _id: recordId,
        businessId: referenceFilter(businessId, secondBusiness),
      });
    }
  });

  it('rejects null fields, missing contact details and excessive public submissions', async () => {
    const submit = (data: object) =>
      request(app.getHttpServer())
        .post('/leads')
        .send({ businessId, name: 'Example', ...data });
    await submit({ email: null, phone: '12345678' }).expect(400);
    await submit({}).expect(400);
    for (let i = 2; i < 15; i++) await submit({ phone: 'invalid' }).expect(400);
    await submit({ email: 'test@example.com' }).expect(429);
    expect(businesses.findById).not.toHaveBeenCalled();
  });

  it('blocks unapproved webhook origins and path prefixes even for an owner', async () => {
    for (const targetUrl of [
      'https://example.com/webhook/demo',
      'http://localhost:5678/webhook-other/demo',
    ]) {
      await request(app.getHttpServer())
        .post('/automation/test')
        .set('Cookie', owner)
        .send({ businessId, event: 'lead.created', targetUrl })
        .expect(400);
    }
  });

  it('rejects webhook tests with no business ID', async () => {
    await request(app.getHttpServer())
      .post('/automation/test')
      .set('Cookie', owner)
      .send({ event: 'lead.created', targetUrl: 'https://example.com' })
      .expect(400);
  });

  it('rejects cross-business creates and webhook tests before side effects', async () => {
    for (const [path, data] of [
      ['/services', { name: 'Visit', durationMinutes: 30, price: 0 }],
      ['/staff', { name: 'Helen' }],
      [
        '/automation/test',
        { event: 'lead.created', targetUrl: 'https://example.com' },
      ],
    ] as const) {
      await request(app.getHttpServer())
        .post(path)
        .set('Cookie', owner)
        .send({ ...data, businessId: foreignBusiness })
        .expect(404);
    }
    expect(businesses.findById).not.toHaveBeenCalled();
  });

  it('prevents a staff member from being assigned services outside their business', async () => {
    members.findOne.mockReturnValue(
      query({ businessId, inviteStatus: 'none' }),
    );
    services.countDocuments.mockReturnValue(query(0));
    await request(app.getHttpServer())
      .patch('/staff/' + staffId)
      .set('Cookie', owner)
      .send({ serviceIds: [recordId] })
      .expect(404);
    expect(services.countDocuments).toHaveBeenCalledWith({
      businessId: referenceFilter(businessId),
      _id: { $in: [recordId] },
    });
    expect(members.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('issues a session only after a pending invite is claimed by an active member', async () => {
    members.findOne.mockReturnValue(
      query({ _id: staffId, businessId, email: employee.email }),
    );
    businesses.findById.mockReturnValue(
      query({ _id: businessId, name: 'Studio' }),
    );
    members.updateOne
      .mockReturnValueOnce(query({ matchedCount: 0 }))
      .mockReturnValueOnce(query({ matchedCount: 1 }));
    users.exists.mockReturnValue(query(null));
    users.create.mockResolvedValue({ ...employee, save: vi.fn() });
    const accept = () =>
      request(app.getHttpServer())
        .post('/staff/invite/test-token/accept')
        .send({ password: 'test-password' });
    await accept().expect(404);
    expect(users.create).not.toHaveBeenCalled();
    const response = await accept().expect(201);
    expect(response.headers['set-cookie']).toHaveLength(2);
    expect(members.updateOne.mock.calls[0][0]).toMatchObject({
      _id: staffId,
      businessId,
      isActive: true,
      inviteStatus: 'pending',
      inviteToken: 'test-token',
    });
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({ staffId, businessId, role: 'staff' }),
    );
  });

  it('prevents invitations from reassigning an existing account', async () => {
    members.findOne.mockReturnValue(
      query({ _id: staffId, businessId, email: employee.email }),
    );
    businesses.findById.mockReturnValue(
      query({ _id: businessId, name: 'Studio' }),
    );
    members.updateOne.mockReturnValue(query({ matchedCount: 1 }));
    users.exists.mockReturnValue(query({ _id: staffUserId }));
    await request(app.getHttpServer())
      .post('/staff/invite/test-token/accept')
      .send({ password: 'test-password' })
      .expect(409);
    expect(users.create).not.toHaveBeenCalled();
  });

  it('requires a service from the selected business for public availability', async () => {
    businesses.findById.mockReturnValue(
      query({ _id: businessId, isActive: true }),
    );
    members.find.mockReturnValue(query([]));
    services.findOne.mockReturnValue(query(null));
    await request(app.getHttpServer())
      .get('/appointments/availability')
      .query({ businessId, serviceId: recordId, date: '2030-01-01' })
      .expect(404);
    expect(services.findOne.mock.calls[0][0]).toEqual({
      _id: recordId,
      businessId: referenceFilter(businessId),
      isActive: true,
    });
    expect(appointments.find).not.toHaveBeenCalled();
  });
});
