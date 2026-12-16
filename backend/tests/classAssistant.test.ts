import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { approveTutorOffer, issueApprovalToken } from '../src/agents/approvalGate.js';
import {
  ClassAssistantBlockedError,
  cancelBooking,
  rescheduleBooking,
  runClassAssistant,
} from '../src/agents/classAssistant.js';
import { runTutorMatchAgent } from '../src/agents/tutorMatchAgent.js';
import {
  EmailDeliveryError,
  SimulatedOutboxMailer,
  type EmailDispatcher,
} from '../src/comms/mailer.js';
import type { AppEnv } from '../src/config/env.js';
import { MockDataStoreAdapter, createDb } from '../src/db/index.js';
import { loadSeedFile, seedDatabase } from '../src/db/seed.js';

const TEST_ENV: AppEnv = {
  NODE_ENV: 'test',
  APP_BASE_URL: 'http://localhost:5173',
  API_PORT: 3001,
  APP_SESSION_SECRET: 'test-session-secret-1234',
  DATA_ADAPTER: 'mock',
};

const REF_DATE = new Date('2026-12-14T10:00:00Z');

describe('Phase 8 — Agent 3: Class Assistant', () => {
  it('sends parent-mediated confirmation, schedules 24h/1h reminders, generates feedback link, and prevents duplicates', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);
    const mailer = new SimulatedOutboxMailer();

    const match = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      referenceDate: REF_DATE,
    });
    assert.ok(match.offer);
    const player = await db.players.getById('PLR-SYN-001');
    assert.ok(player);

    const token = issueApprovalToken(TEST_ENV, {
      offer_id: match.offer.offer_id,
      parent_id: player.parent_id,
      player_id: player.player_id,
      expires_at: match.offer.expires_at,
      now: REF_DATE,
    });
    const approved = await approveTutorOffer(db, TEST_ENV, {
      offerId: match.offer.offer_id,
      approvalToken: token,
      now: REF_DATE,
    });

    const first = await runClassAssistant(db, TEST_ENV, {
      bookingId: approved.booking.booking_id,
      action: 'CONFIRMATION',
      timezone: 'Asia/Dubai',
      mailer,
    });

    assert.equal(first.duplicate, false);
    assert.equal(first.reminder_status, 'SCHEDULED');
    assert.ok(first.feedback_url.includes(approved.booking.booking_id));
    assert.ok(first.event_timestamps.reminder_24h_at);
    assert.ok(first.event_timestamps.reminder_1h_at);
    assert.equal(mailer.sentMessages.length, 1);
    assert.equal(mailer.sentMessages[0]?.to[0], 'maya.vance.syn@example.test');
    assert.equal(mailer.sentMessages[0]?.cc?.[0], 'priya.nair.syn@example.test');

    // Duplicate BOOKING_CONFIRMED event must skip sending a second email
    const duplicate = await runClassAssistant(db, TEST_ENV, {
      bookingId: approved.booking.booking_id,
      action: 'CONFIRMATION',
      timezone: 'Asia/Dubai',
      mailer,
    });
    assert.equal(duplicate.duplicate, true);
    assert.equal(mailer.sentMessages.length, 1);
  });

  it('blocks activation for pending or rejected offers/bookings', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);
    const mailer = new SimulatedOutboxMailer();

    const match = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      referenceDate: REF_DATE,
    });
    assert.ok(match.offer);

    // Create an unapproved pending booking directly to verify Class Assistant gate
    await db.bookings.create({
      booking_id: 'BKG-PEND-1',
      offer_id: match.offer.offer_id,
      player_id: 'PLR-SYN-001',
      tutor_id: match.offer.tutor_id,
      start_at: match.offer.proposed_start,
      end_at: match.offer.proposed_end,
      booking_status: 'PENDING_PARENT_APPROVAL',
      parent_approval_at: REF_DATE.toISOString(),
    });

    await assert.rejects(
      () =>
        runClassAssistant(db, TEST_ENV, {
          bookingId: 'BKG-PEND-1',
          mailer,
        }),
      ClassAssistantBlockedError,
    );
    assert.equal(mailer.sentMessages.length, 0);
  });

  it('supports reschedule and cancel events and logs Gmail errors cleanly', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);
    const mailer = new SimulatedOutboxMailer();

    const match = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      referenceDate: REF_DATE,
    });
    assert.ok(match.offer);
    const player = await db.players.getById('PLR-SYN-001');
    assert.ok(player);

    const token = issueApprovalToken(TEST_ENV, {
      offer_id: match.offer.offer_id,
      parent_id: player.parent_id,
      player_id: player.player_id,
      expires_at: match.offer.expires_at,
      now: REF_DATE,
    });
    const approved = await approveTutorOffer(db, TEST_ENV, {
      offerId: match.offer.offer_id,
      approvalToken: token,
      now: REF_DATE,
    });

    const rescheduled = await rescheduleBooking(db, TEST_ENV, {
      bookingId: approved.booking.booking_id,
      newStartAt: '2026-12-20T16:00:00Z',
      newEndAt: '2026-12-20T17:00:00Z',
      timezone: 'UTC',
      mailer,
    });
    assert.equal(rescheduled.booking.booking_status, 'RESCHEDULED');
    assert.equal(rescheduled.assistant.reminder_status, 'RESCHEDULED');

    const cancelled = await cancelBooking(db, TEST_ENV, {
      bookingId: approved.booking.booking_id,
      timezone: 'UTC',
      mailer,
    });
    assert.equal(cancelled.booking.booking_status, 'CANCELLED');
    assert.equal(cancelled.assistant.reminder_status, 'CANCELLED');

    // Sending feedback link on a cancelled booking must be blocked
    await assert.rejects(
      () =>
        runClassAssistant(db, TEST_ENV, {
          bookingId: approved.booking.booking_id,
          action: 'SEND_FEEDBACK_LINK',
          mailer,
        }),
      ClassAssistantBlockedError,
    );

    // Simulate Gmail transport failure
    const failingMailer: EmailDispatcher = {
      send: () => Promise.reject(new EmailDeliveryError('Gmail OAuth token expired')),
    };

    await db.bookings.update(approved.booking.booking_id, {
      ...approved.booking,
      booking_status: 'CONFIRMED',
    });

    await assert.rejects(
      () =>
        runClassAssistant(db, TEST_ENV, {
          bookingId: approved.booking.booking_id,
          action: 'CONFIRMATION',
          eventId: 'EVT-FAIL-MAIL-1',
          mailer: failingMailer,
        }),
      EmailDeliveryError,
    );

    const logs = await db.agentLogs.listByPlayerId('PLR-SYN-001');
    assert.ok(logs.some((l) => l.agent_name === 'Class Assistant' && l.status === 'FAILED'));
  });
});
