import { BadRequestException } from '@nestjs/common';
import type { Response } from 'express';
import { DateTime } from 'luxon';
import type { Types } from 'mongoose';

export interface TimelineQuery {
  businessId: string;
  status?: string;
  from?: string;
  to?: string;
  limit?: string;
  cursor?: string;
  q?: string;
}

function timestamp(value: string) {
  if (
    typeof value === 'string' &&
    /^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(value)
  ) {
    const date = DateTime.fromISO(value);
    if (date.isValid) return date.toJSDate();
  }
  throw new BadRequestException('Expected an ISO timestamp with timezone');
}

// Tie-break equal timestamps with _id so page boundaries remain deterministic.
export class TimelinePage {
  readonly limit: number;
  readonly filter: Record<string, unknown> = {};
  readonly sort: Record<string, 1 | -1>;

  constructor(
    query: TimelineQuery,
    private readonly field: 'startTime' | 'createdAt',
    direction: 1 | -1,
    statuses: readonly string[] = [],
    searchFields: readonly string[] = [],
  ) {
    const { cursor, limit, from, to, status } = query;
    this.sort = { [field]: direction, _id: direction };
    if (
      limit !== undefined &&
      (typeof limit !== 'string' ||
        !/^[1-9]\d{0,2}$/.test(limit) ||
        Number(limit) > 200)
    )
      throw new BadRequestException('Limit must be 1 to 200');
    this.limit = Number(limit ?? 100);
    if (status !== undefined) {
      if (!statuses.includes(status))
        throw new BadRequestException('Invalid status');
      this.filter.status = status;
    }
    if (query.q !== undefined) {
      if (
        !searchFields.length ||
        typeof query.q !== 'string' ||
        query.q.length > 100 ||
        query.q.includes('\0')
      )
        throw new BadRequestException('Invalid search query');
      const text = query.q.trim();
      if (text) {
        const literal = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        this.filter.$and = [
          {
            $or: searchFields.map((key) => ({
              [key]: { $regex: literal, $options: 'i' },
            })),
          },
        ];
      }
    }
    const start = from === undefined ? undefined : timestamp(from);
    const end = to === undefined ? undefined : timestamp(to);
    if (start && end && start >= end)
      throw new BadRequestException('Invalid date range');
    if (start || end)
      this.filter[field] = {
        ...(start ? { $gte: start } : {}),
        ...(end ? { $lt: end } : {}),
      };
    if (cursor !== undefined) {
      if (
        typeof cursor !== 'string' ||
        !/^\d{1,15}\.[a-f0-9]{24}$/.test(cursor)
      )
        throw new BadRequestException('Invalid cursor');
      const [ms, id] = cursor.split('.');
      const time = new Date(Number(ms));
      const comparison = direction === 1 ? '$gt' : '$lt';
      this.filter.$or = [
        { [field]: { [comparison]: time } },
        { [field]: time, _id: { [comparison]: id } },
      ];
    }
  }

  respond<T extends { _id: Types.ObjectId; get(path: string): unknown }>(
    items: T[],
    response: Response,
  ) {
    if (items.length > this.limit) {
      const last = items[this.limit - 1];
      const time = last.get(this.field) as Date;
      response.setHeader(
        'X-Next-Cursor',
        time.getTime() + '.' + last._id.toString(),
      );
      items.pop();
    }
    return items;
  }
}
