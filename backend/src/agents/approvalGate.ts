import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { AppEnv } from '../config/env.js';
import {
  createStableId,
  type BookingRecord,
  type GoldenBootsDb,
  type MatchOfferRecord,
} from '../db/index.js';
import { createEventEnvelope, type EventEnvelope } from '../events/envelope.js';
import { dispatchEventToN8n } from '../events/n8nClient.js';
import { runTutorMatchAgent, type TutorMatchAgentOutput } from './tutorMatchAgent.js';

export class ApprovalAuthError extends Error {
  public readonly code = 'APPROVAL_UNAUTHORIZED';
  public readonly statusCode: number;

  constructor(message: string, statusCode = 401) {
    super(message);
    this.name = 'ApprovalAuthError';
    this.statusCode = statusCode;
  }
}

export class OfferExpiredError extends Error {
  public readonly code = 'OFFER_EXPIRED';
  public readonly statusCode = 410;

  constructor(message = 'Tutor offer or approval token has expired') {
    super(message);
    this.name = 'OfferExpiredError';
  }
}

export class InvalidOfferStateError extends Error {
  public readonly code = 'INVALID_OFFER_STATE';
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = 'InvalidOfferStateError';
  }
}

const approvalTokenPayloadSchema = z.object({
  offer_id: z.string().min(3),
  parent_id: z.string().min(3),
  player_id: z.string().min(3),
  jti: z.string().min(8),
  exp: z.number().int().positive(),
});

export type ApprovalTokenPayload = z.infer<typeof approvalTokenPayloadSchema>;

function signPayload(secret: string, encodedPayload: string): string {
  return createHmac('sha256', secret).update(encodedPayload, 'utf8').digest('base64url');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function issueApprovalToken(
  appEnv: AppEnv,
  params: {
    offer_id: string;
    parent_id: string;
    player_id: string;
    expires_at: string;
    now?: Date;
  },
): string {
  const nowMs = (params.now ?? new Date()).getTime();
  const offerExpMs = Date.parse(params.expires_at);
  const expMs = Number.isNaN(offerExpMs) ? nowMs + 48 * 3_600_000 : offerExpMs;

  const payload: ApprovalTokenPayload = {
    offer_id: params.offer_id,
    parent_id: params.parent_id,
    player_id: params.player_id,
    jti: randomUUID(),
    exp: expMs,
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(appEnv.APP_SESSION_SECRET, encoded);
  return `${encoded}.${sig}`;
}

export function verifyApprovalToken(
  appEnv: AppEnv,
  token: string,
  now: Date = new Date(),
): ApprovalTokenPayload {
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new ApprovalAuthError('Malformed approval token', 401);
  }
  const [encoded = '', providedSig = ''] = parts;
  const expectedSig = signPayload(appEnv.APP_SESSION_SECRET, encoded);

  if (!safeEqualStrings(expectedSig, providedSig)) {
    throw new ApprovalAuthError('Invalid approval token signature', 401);
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new ApprovalAuthError('Invalid approval token payload', 401);
  }

  const parsed = approvalTokenPayloadSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new ApprovalAuthError('Invalid approval token claims', 401);
  }

  if (now.getTime() > parsed.data.exp) {
    throw new OfferExpiredError('Approval token has expired');
  }

  return parsed.data;
}

const VALID_APPROVAL_TRANSITIONS: Record<
  MatchOfferRecord['approval_status'],
  readonly MatchOfferRecord['approval_status'][]
> = {
  OFFERED: ['PENDING_PARENT_APPROVAL', 'EXPIRED'],
  PENDING_PARENT_APPROVAL: ['CONFIRMED', 'REJECTED', 'EXPIRED'],
  CONFIRMED: [],
  REJECTED: [],
  EXPIRED: [],
};

function assertTransitionAllowed(
  fromStatus: MatchOfferRecord['approval_status'],
  toStatus: MatchOfferRecord['approval_status'],
): void {
  const allowed = VALID_APPROVAL_TRANSITIONS[fromStatus];
  if (!allowed.includes(toStatus)) {
    throw new InvalidOfferStateError(
      `Cannot transition offer from "${fromStatus}" to "${toStatus}"`,
    );
  }
}

export interface ParentDecisionInput {
  offerId: string;
  approvalToken: string;
  correlationId?: string;
  now?: Date;
}

export interface ApproveOfferResult {
  offer: MatchOfferRecord;
  booking: BookingRecord;
  approvedByParentId: string;
  approvedAt: string;
  parentApprovalEvent: EventEnvelope;
  bookingConfirmedEvent: EventEnvelope;
  n8nDispatched: boolean;
}

export interface RejectOfferResult {
  offer: MatchOfferRecord;
  rejectedByParentId: string;
  rejectedAt: string;
  parentApprovalEvent: EventEnvelope;
  alternativeMatch: TutorMatchAgentOutput;
}

const consumedTokenNonces = new Set<string>();

async function verifyOfferAndParent(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  input: ParentDecisionInput,
): Promise<{
  offer: MatchOfferRecord;
  tokenPayload: ApprovalTokenPayload;
  now: Date;
}> {
  const now = input.now ?? new Date();
  const tokenPayload = verifyApprovalToken(appEnv, input.approvalToken, now);

  if (tokenPayload.offer_id !== input.offerId) {
    throw new ApprovalAuthError('Approval token does not match requested offer', 403);
  }

  if (consumedTokenNonces.has(tokenPayload.jti)) {
    throw new InvalidOfferStateError('Approval token has already been used (replay blocked)');
  }

  const offer = await db.matchOffers.getById(input.offerId);
  if (!offer) {
    throw new InvalidOfferStateError(`Offer "${input.offerId}" does not exist`);
  }

  const player = await db.players.getById(offer.player_id);
  if (!player || player.parent_id !== tokenPayload.parent_id) {
    throw new ApprovalAuthError(
      'Authenticated parent is not authorized for this player offer',
      403,
    );
  }

  if (Date.parse(offer.expires_at) <= now.getTime()) {
    if (offer.approval_status === 'PENDING_PARENT_APPROVAL') {
      await db.matchOffers.update(offer.offer_id, {
        ...offer,
        approval_status: 'EXPIRED',
      });
    }
    throw new OfferExpiredError(`Offer "${offer.offer_id}" expired at ${offer.expires_at}`);
  }

  return { offer, tokenPayload, now };
}

export async function approveTutorOffer(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  input: ParentDecisionInput,
): Promise<ApproveOfferResult> {
  const { offer, tokenPayload, now } = await verifyOfferAndParent(db, appEnv, input);

  assertTransitionAllowed(offer.approval_status, 'CONFIRMED');
  consumedTokenNonces.add(tokenPayload.jti);

  const approvedAt = now.toISOString();
  const updatedOffer = await db.matchOffers.update(offer.offer_id, {
    ...offer,
    approval_status: 'CONFIRMED',
  });

  const booking = await db.bookings.create({
    booking_id: createStableId('BKG'),
    offer_id: updatedOffer.offer_id,
    player_id: updatedOffer.player_id,
    tutor_id: updatedOffer.tutor_id,
    start_at: updatedOffer.proposed_start,
    end_at: updatedOffer.proposed_end,
    booking_status: 'CONFIRMED',
    parent_approval_at: approvedAt,
  });

  const parentApprovalEvent = createEventEnvelope({
    eventName: 'PARENT_APPROVAL_RECEIVED',
    playerId: updatedOffer.player_id,
    ...(input.correlationId ? { correlationId: input.correlationId } : {}),
    payload: {
      offer_id: updatedOffer.offer_id,
      parent_id: tokenPayload.parent_id,
      decision: 'APPROVED',
      approved_at: approvedAt,
    },
  });

  const bookingConfirmedEvent = createEventEnvelope({
    eventName: 'BOOKING_CONFIRMED',
    playerId: updatedOffer.player_id,
    correlationId: parentApprovalEvent.correlation_id,
    payload: {
      booking_id: booking.booking_id,
      offer_id: booking.offer_id,
      tutor_id: booking.tutor_id,
      start_at: booking.start_at,
      end_at: booking.end_at,
      parent_approval_at: booking.parent_approval_at,
    },
  });

  await db.agentLogs.create({
    execution_id: createStableId('EXE'),
    agent_name: 'Tutor Match Agent',
    event_name: 'BOOKING_CONFIRMED',
    player_id: updatedOffer.player_id,
    correlation_id: bookingConfirmedEvent.correlation_id,
    status: 'SUCCESS',
    started_at: approvedAt,
    completed_at: new Date().toISOString(),
    output_ref: `evt:${bookingConfirmedEvent.event_id}|ref:${booking.booking_id}|parent:${tokenPayload.parent_id}`,
    error_summary: '',
  });

  let n8nDispatched = false;
  if (appEnv.N8N_BASE_URL && appEnv.N8N_WEBHOOK_SECRET) {
    await dispatchEventToN8n(
      appEnv,
      '/webhook/golden-boots/class-assistant',
      bookingConfirmedEvent,
    );
    n8nDispatched = true;
  }

  return {
    offer: updatedOffer,
    booking,
    approvedByParentId: tokenPayload.parent_id,
    approvedAt,
    parentApprovalEvent,
    bookingConfirmedEvent,
    n8nDispatched,
  };
}

export async function rejectTutorOffer(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  input: ParentDecisionInput,
): Promise<RejectOfferResult> {
  const { offer, tokenPayload, now } = await verifyOfferAndParent(db, appEnv, input);

  assertTransitionAllowed(offer.approval_status, 'REJECTED');
  consumedTokenNonces.add(tokenPayload.jti);

  const rejectedAt = now.toISOString();
  const updatedOffer = await db.matchOffers.update(offer.offer_id, {
    ...offer,
    approval_status: 'REJECTED',
  });

  const parentApprovalEvent = createEventEnvelope({
    eventName: 'PARENT_APPROVAL_RECEIVED',
    playerId: updatedOffer.player_id,
    ...(input.correlationId ? { correlationId: input.correlationId } : {}),
    payload: {
      offer_id: updatedOffer.offer_id,
      parent_id: tokenPayload.parent_id,
      decision: 'REJECTED',
      rejected_at: rejectedAt,
    },
  });

  await db.agentLogs.create({
    execution_id: createStableId('EXE'),
    agent_name: 'Tutor Match Agent',
    event_name: 'PARENT_APPROVAL_RECEIVED',
    player_id: updatedOffer.player_id,
    correlation_id: parentApprovalEvent.correlation_id,
    status: 'SUCCESS',
    started_at: rejectedAt,
    completed_at: new Date().toISOString(),
    output_ref: `evt:${parentApprovalEvent.event_id}|ref:${updatedOffer.offer_id}:REJECTED`,
    error_summary: '',
  });

  const alternativeMatch = await runTutorMatchAgent(db, appEnv, {
    playerId: updatedOffer.player_id,
    correlationId: parentApprovalEvent.correlation_id,
    referenceDate: now,
  });

  return {
    offer: updatedOffer,
    rejectedByParentId: tokenPayload.parent_id,
    rejectedAt,
    parentApprovalEvent,
    alternativeMatch,
  };
}
