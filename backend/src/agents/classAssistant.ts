import type { AppEnv } from '../config/env.js';
import {
  defaultOutboxMailer,
  type EmailDispatcher,
} from '../comms/mailer.js';
import type { BookingRecord, GoldenBootsDb } from '../db/index.js';
import { runWithAgentLogging } from '../events/agentLogger.js';
import { createEventEnvelope, type EventEnvelope } from '../events/envelope.js';
import { dispatchEventToN8n } from '../events/n8nClient.js';
import { ValidationInputError } from './profileAgent.js';

export class ClassAssistantBlockedError extends Error {
  public readonly code = 'CLASS_ASSISTANT_BLOCKED';
  public readonly statusCode = 403;

  constructor(message: string) {
    super(message);
    this.name = 'ClassAssistantBlockedError';
  }
}

export type ClassAssistantAction =
  | 'CONFIRMATION'
  | 'RESCHEDULE'
  | 'CANCEL'
  | 'SEND_FEEDBACK_LINK';

export interface ClassAssistantOutput {
  message_id: string;
  booking_id: string;
  reminder_status: 'SCHEDULED' | 'RESCHEDULED' | 'CANCELLED' | 'FEEDBACK_SENT';
  feedback_url: string;
  delivery_mode: 'simulated-outbox' | 'gmail-webhook';
  event_timestamps: {
    sent_at: string;
    reminder_24h_at?: string;
    reminder_1h_at?: string;
  };
  duplicate: boolean;
  execution_id: string;
  n8n_dispatched: boolean;
}

function formatInTimezone(isoTimestamp: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoTimestamp));
  } catch {
    return isoTimestamp;
  }
}

function computeReminderTimes(startAtIso: string): {
  reminder24hAt: string;
  reminder1hAt: string;
} {
  const startMs = Date.parse(startAtIso);
  return {
    reminder24hAt: new Date(startMs - 24 * 3_600_000).toISOString(),
    reminder1hAt: new Date(startMs - 3_600_000).toISOString(),
  };
}

export interface RunClassAssistantOptions {
  bookingId: string;
  action?: ClassAssistantAction;
  timezone?: string;
  correlationId?: string;
  eventId?: string;
  mailer?: EmailDispatcher;
}

export async function runClassAssistant(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  options: RunClassAssistantOptions,
): Promise<ClassAssistantOutput> {
  const action = options.action ?? 'CONFIRMATION';
  const timezone = options.timezone ?? 'UTC';
  const mailer = options.mailer ?? defaultOutboxMailer;

  const booking = await db.bookings.getById(options.bookingId);
  if (!booking) {
    throw new ValidationInputError(`Booking "${options.bookingId}" was not found`);
  }

  const offer = await db.matchOffers.getById(booking.offer_id);
  if (offer && offer.approval_status !== 'CONFIRMED') {
    throw new ClassAssistantBlockedError(
      `Class Assistant blocked: offer "${offer.offer_id}" has status "${offer.approval_status}", not CONFIRMED`,
    );
  }

  if (booking.booking_status === 'PENDING_PARENT_APPROVAL') {
    throw new ClassAssistantBlockedError(
      `Class Assistant blocked: booking "${booking.booking_id}" is PENDING_PARENT_APPROVAL`,
    );
  }

  if (booking.booking_status === 'CANCELLED' && action !== 'CANCEL') {
    throw new ClassAssistantBlockedError(
      `Class Assistant blocked: booking "${booking.booking_id}" is CANCELLED`,
    );
  }

  const [player, tutor] = await Promise.all([
    db.players.getById(booking.player_id),
    db.tutors.getById(booking.tutor_id),
  ]);
  if (!player) {
    throw new ValidationInputError(`Player "${booking.player_id}" not found for booking`);
  }
  const parent = await db.parents.getById(player.parent_id);
  if (!parent) {
    throw new ValidationInputError(`Parent "${player.parent_id}" not found for booking`);
  }

  const triggerEventId =
    options.eventId ?? `EVT-CA-${booking.booking_id}-${action}`;

  const triggerEnvelope: EventEnvelope = createEventEnvelope({
    eventName: 'BOOKING_CONFIRMED',
    playerId: booking.player_id,
    eventId: triggerEventId,
    ...(options.correlationId ? { correlationId: options.correlationId } : {}),
    payload: {
      booking_id: booking.booking_id,
      action,
      timezone,
    },
  });

  const baseAppUrl = appEnv.APP_BASE_URL.replace(/\/+$/, '');
  const feedbackUrl = `${baseAppUrl}/parent?tab=feedback&bookingId=${encodeURIComponent(booking.booking_id)}`;

  const logged = await runWithAgentLogging<{
    messageId: string;
    reminderStatus: ClassAssistantOutput['reminder_status'];
    deliveryMode: 'simulated-outbox' | 'gmail-webhook';
    sentAt: string;
    reminder24hAt?: string;
    reminder1hAt?: string;
    n8nDispatched: boolean;
  }>(db, 'Class Assistant', triggerEnvelope, async () => {
    const localSlot = formatInTimezone(booking.start_at, timezone);
    const { reminder24hAt, reminder1hAt } = computeReminderTimes(booking.start_at);

    let subject: string;
    let body: string;
    let reminderStatus: ClassAssistantOutput['reminder_status'];

    if (action === 'CANCEL') {
      subject = `[Golden Boots] Class Cancelled — ${player.first_name} (${booking.booking_id})`;
      body = `Hello ${parent.parent_name}, booking ${booking.booking_id} scheduled for ${localSlot} (${timezone}) has been cancelled. Scheduled reminders are cleared.`;
      reminderStatus = 'CANCELLED';
    } else if (action === 'RESCHEDULE') {
      subject = `[Golden Boots] Class Rescheduled — ${player.first_name} (${booking.booking_id})`;
      body = `Hello ${parent.parent_name}, booking ${booking.booking_id} has been rescheduled to ${localSlot} (${timezone}). New 24h and 1h reminders are scheduled.`;
      reminderStatus = 'RESCHEDULED';
    } else if (action === 'SEND_FEEDBACK_LINK') {
      subject = `[Golden Boots] Post-Class Feedback — ${player.first_name} (${booking.booking_id})`;
      body = `Hello ${parent.parent_name}, please share post-class feedback for ${booking.booking_id} at: ${feedbackUrl}`;
      reminderStatus = 'FEEDBACK_SENT';
    } else {
      subject = `[Golden Boots] Class Confirmed — ${player.first_name} (${booking.booking_id})`;
      body = `Hello ${parent.parent_name}, your tutoring session (${booking.booking_id}) with ${tutor?.tutor_display_name ?? booking.tutor_id} is confirmed for ${localSlot} (${timezone}). 24h and 1h reminders are scheduled. Post-class feedback link: ${feedbackUrl}`;
      reminderStatus = 'SCHEDULED';
    }

    const emailResult = await mailer.send({
      parentEmail: parent.parent_email,
      to: [parent.parent_email],
      ...(tutor?.tutor_email ? { cc: [tutor.tutor_email] } : {}),
      subject,
      textBody: body,
      idempotencyKey: `${booking.booking_id}:${action}:${triggerEnvelope.event_id}`,
    });

    let n8nDispatched = false;
    if (appEnv.N8N_BASE_URL && appEnv.N8N_WEBHOOK_SECRET) {
      try {
        await dispatchEventToN8n(appEnv, '/webhook/golden-boots/class-assistant', triggerEnvelope);
        n8nDispatched = true;
      } catch {
        // n8n is optional — dispatch failure must not block the class assistant response
      }
    }

    return {
      result: {
        messageId: emailResult.message_id,
        reminderStatus,
        deliveryMode: emailResult.delivery_mode,
        sentAt: emailResult.sent_at,
        ...(action === 'CONFIRMATION' || action === 'RESCHEDULE'
          ? { reminder24hAt, reminder1hAt }
          : {}),
        n8nDispatched,
      },
      outputRef: `${booking.booking_id}:${action}:${emailResult.message_id}`,
    };
  });

  if (logged.duplicate || !logged.result) {
    return {
      message_id: 'DUPLICATE_SKIPPED',
      booking_id: booking.booking_id,
      reminder_status: action === 'CANCEL' ? 'CANCELLED' : 'SCHEDULED',
      feedback_url: feedbackUrl,
      delivery_mode: 'simulated-outbox',
      event_timestamps: { sent_at: logged.log.completed_at },
      duplicate: true,
      execution_id: logged.log.execution_id,
      n8n_dispatched: false,
    };
  }

  return {
    message_id: logged.result.messageId,
    booking_id: booking.booking_id,
    reminder_status: logged.result.reminderStatus,
    feedback_url: feedbackUrl,
    delivery_mode: logged.result.deliveryMode,
    event_timestamps: {
      sent_at: logged.result.sentAt,
      ...(logged.result.reminder24hAt
        ? { reminder_24h_at: logged.result.reminder24hAt }
        : {}),
      ...(logged.result.reminder1hAt
        ? { reminder_1h_at: logged.result.reminder1hAt }
        : {}),
    },
    duplicate: false,
    execution_id: logged.log.execution_id,
    n8n_dispatched: logged.result.n8nDispatched,
  };
}

export async function rescheduleBooking(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  params: {
    bookingId: string;
    newStartAt: string;
    newEndAt: string;
    timezone?: string;
    mailer?: EmailDispatcher;
  },
): Promise<{ booking: BookingRecord; assistant: ClassAssistantOutput }> {
  const existing = await db.bookings.getById(params.bookingId);
  if (!existing) {
    throw new ValidationInputError(`Booking "${params.bookingId}" was not found`);
  }
  if (
    existing.booking_status !== 'CONFIRMED' &&
    existing.booking_status !== 'RESCHEDULED'
  ) {
    throw new ClassAssistantBlockedError(
      `Only CONFIRMED or RESCHEDULED bookings can be rescheduled (current: ${existing.booking_status})`,
    );
  }
  if (Date.parse(params.newStartAt) >= Date.parse(params.newEndAt)) {
    throw new ValidationInputError('new_end_at must be after new_start_at');
  }

  const updated = await db.bookings.update(existing.booking_id, {
    ...existing,
    start_at: params.newStartAt,
    end_at: params.newEndAt,
    booking_status: 'RESCHEDULED',
  });

  const assistant = await runClassAssistant(db, appEnv, {
    bookingId: updated.booking_id,
    action: 'RESCHEDULE',
    ...(params.timezone ? { timezone: params.timezone } : {}),
    ...(params.mailer ? { mailer: params.mailer } : {}),
  });

  return { booking: updated, assistant };
}

export async function cancelBooking(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  params: {
    bookingId: string;
    timezone?: string;
    mailer?: EmailDispatcher;
  },
): Promise<{ booking: BookingRecord; assistant: ClassAssistantOutput }> {
  const existing = await db.bookings.getById(params.bookingId);
  if (!existing) {
    throw new ValidationInputError(`Booking "${params.bookingId}" was not found`);
  }
  if (existing.booking_status === 'PENDING_PARENT_APPROVAL') {
    throw new ClassAssistantBlockedError(
      'Pending offers must be rejected via the Approval Gate before confirmation',
    );
  }

  const updated = await db.bookings.update(existing.booking_id, {
    ...existing,
    booking_status: 'CANCELLED',
  });

  const assistant = await runClassAssistant(db, appEnv, {
    bookingId: updated.booking_id,
    action: 'CANCEL',
    ...(params.timezone ? { timezone: params.timezone } : {}),
    ...(params.mailer ? { mailer: params.mailer } : {}),
  });

  return { booking: updated, assistant };
}
