import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Business } from '../businesses/schemas/business.schema.js';
import { TimelinePage } from '../common/timeline-page.js';
import { transition } from './appointments.service.js';
import { workingWindow } from './scheduling.service.js';

describe('Business-local opening hours', () => {
  const business = {
    timezone: 'America/New_York',
    workingHours: [
      { dayOfWeek: 0, openTime: '00:00', closeTime: '04:00', isClosed: false },
    ],
  } as Business;
  it.each([
    ['2026-03-08', 3],
    ['2026-11-01', 5],
  ] as const)('uses elapsed time through DST on %s', (date, hours) => {
    const window = workingWindow(business, date)!;
    expect(window.end - window.start).toBe(hours * 3600000);
  });
  it('rejects impossible dates and skips closed days', () => {
    expect(() => workingWindow(business, '2026-02-29')).toThrow(
      BadRequestException,
    );
    expect(workingWindow(business, '2026-03-09')).toBeNull();
  });
});

describe('Appointment lifecycle', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  const visit = {
    status: 'confirmed',
    paymentStatus: 'paid',
    depositAmount: 20,
    razorpayPaymentId: 'pay_1',
    startTime: new Date('2026-01-01T12:00:00Z'),
  } as const;
  it('includes the refund cutoff and retains the deposit after the cutoff', () => {
    expect(transition(visit, 'cancelled', 12, now)).toMatchObject({
      paymentStatus: 'refund_pending',
    });
    expect(transition(visit, 'cancelled', 12, new Date(+now + 1))).toEqual({
      status: 'cancelled',
    });
  });
  it('prevents manual confirmation of an unpaid deposit', () => {
    expect(() =>
      transition(
        { ...visit, status: 'pending', paymentStatus: 'pending' },
        'confirmed',
        0,
        now,
      ),
    ).toThrow(ConflictException);
  });
  it.each(['completed', 'no_show'] as const)(
    'allows %s only when a confirmed visit has started',
    (status) => {
      expect(() => transition(visit, status, 0, now)).toThrow(
        ConflictException,
      );
      expect(transition(visit, status, 0, visit.startTime)).toEqual({ status });
      expect(() =>
        transition({ ...visit, status }, 'cancelled', 0, now),
      ).toThrow(ConflictException);
    },
  );
  it('never reopens cancelled visits', () => {
    expect(() =>
      transition({ ...visit, status: 'cancelled' }, 'confirmed', 0, now),
    ).toThrow(ConflictException);
  });
});

describe('History filters', () => {
  it.each([
    { limit: '201' },
    { limit: '0' },
    { cursor: 'bad' },
    { status: 'made-up' },
    { from: '2026-01-01T09:30:00' },
    { from: '2026-02-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
  ])('rejects invalid input %o', (query) => {
    expect(
      () => new TimelinePage({ businessId: 'id', ...query }, 'createdAt', -1),
    ).toThrow(BadRequestException);
  });
});
