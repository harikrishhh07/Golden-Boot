import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { isoTimestampSchema } from '../db/schemas.js';

export const coreEventNameSchema = z.enum([
  'CONNECTIVITY_TEST',
  'PLAYER_PROFILE_CREATED',
  'TUTOR_OFFER_CREATED',
  'PARENT_APPROVAL_RECEIVED',
  'BOOKING_CONFIRMED',
  'CLASS_FEEDBACK_SUBMITTED',
  'PROGRESS_REPORT_CREATED',
  'FOOTBALL_PLAN_CREATED',
  'COACH_ASSESSMENT_SUBMITTED',
  'PERFORMANCE_REPORT_CREATED',
]);

export type CoreEventName = z.infer<typeof coreEventNameSchema>;

export const eventEnvelopeSchema = z
  .object({
    event_id: z.string().trim().min(4),
    event_name: coreEventNameSchema,
    created_at: isoTimestampSchema,
    player_id: z.string().trim().min(3),
    correlation_id: z.string().trim().min(4),
    payload: z.record(z.unknown()),
  })
  .strict();

export type EventEnvelope = z.infer<typeof eventEnvelopeSchema>;

export function createEventEnvelope(params: {
  eventName: CoreEventName;
  playerId: string;
  correlationId?: string;
  payload: Record<string, unknown>;
  eventId?: string;
}): EventEnvelope {
  return eventEnvelopeSchema.parse({
    event_id: params.eventId ?? `EVT-${randomUUID().slice(0, 12).toUpperCase()}`,
    event_name: params.eventName,
    created_at: new Date().toISOString(),
    player_id: params.playerId,
    correlation_id:
      params.correlationId ?? `CORR-${randomUUID().slice(0, 12).toUpperCase()}`,
    payload: params.payload,
  });
}
