import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ZodError } from 'zod';
import { ApprovalAuthError, approveTutorOffer, issueApprovalToken } from '../src/agents/approvalGate.js';
import { runProgressAgent, submitBookingFeedback } from '../src/agents/progressAgent.js';
import { runTutorMatchAgent } from '../src/agents/tutorMatchAgent.js';
import { LlmOutputValidationError, type StructuredLlmInvoker } from '../src/ai/llmClient.js';
import {
  EmailDeliveryError,
  SimulatedOutboxMailer,
  type EmailDispatcher,
} from '../src/comms/mailer.js';
import type { AppEnv } from '../src/config/env.js';
import { DuplicateRecordError, MockDataStoreAdapter, createDb } from '../src/db/index.js';
import { loadSeedFile, seedDatabase } from '../src/db/seed.js';

const TEST_ENV: AppEnv = {
  NODE_ENV: 'test',
  APP_BASE_URL: 'http://localhost:5173',
  API_PORT: 3001,
  APP_SESSION_SECRET: 'test-session-secret-1234',
  DATA_ADAPTER: 'mock',
};

const REF_DATE = new Date('2026-12-14T10:00:00Z');

async function createConfirmedBooking(db: ReturnType<typeof createDb>) {
  const seed = await loadSeedFile();
  await seedDatabase(db, seed);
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
  return approveTutorOffer(db, TEST_ENV, {
    offerId: match.offer.offer_id,
    approvalToken: token,
    now: REF_DATE,
  });
}

describe('Phase 9 — Feedback & Agent 4: Progress Agent', () => {
  it('stores feedback, handles missing prior history safely, separates facts from notes, and emails parent + authorized tutor', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const { booking } = await createConfirmedBooking(db);
    const mailer = new SimulatedOutboxMailer();

    // Verify no prior reports exist (missing history case)
    assert.equal((await db.progressReports.listByPlayerId('PLR-SYN-001')).length, 0);

    const submitted = await submitBookingFeedback(db, {
      booking_id: booking.booking_id,
      parent_id: 'PAR-SYN-001',
      attended: true,
      understanding_rating: 4,
      tutor_rating: 5,
      homework_status: 'COMPLETED',
      parent_comment: 'Felt more confident with linear equations.',
    });
    assert.equal(submitted.booking.booking_status, 'COMPLETED');

    const result = await runProgressAgent(db, TEST_ENV, {
      feedbackId: submitted.feedback.feedback_id,
      mailer,
    });

    assert.equal(result.duplicate, false);
    assert.ok(result.report);
    assert.equal(result.emitted_event?.event_name, 'PROGRESS_REPORT_CREATED');
    assert.ok(
      result.structured_output?.observed_progress.measured_facts.some((f) =>
        f.includes('understanding=4/5'),
      ),
    );
    assert.ok(
      result.structured_output?.observed_progress.subjective_notes.some((n) =>
        n.includes('Felt more confident'),
      ),
    );
    assert.equal(mailer.sentMessages.length, 1);
    assert.equal(mailer.sentMessages[0]?.to[0], 'maya.vance.syn@example.test');
    assert.equal(mailer.sentMessages[0]?.cc?.[0], 'priya.nair.syn@example.test');
  });

  it('rejects malformed feedback, unauthorized parent ownership, and duplicate feedback submission', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const { booking } = await createConfirmedBooking(db);

    await assert.rejects(
      () =>
        submitBookingFeedback(db, {
          booking_id: booking.booking_id,
          attended: true,
          understanding_rating: 7, // Invalid rating > 5
          tutor_rating: 5,
          homework_status: 'COMPLETED',
          parent_comment: 'Invalid rating',
        }),
      ZodError,
    );

    await assert.rejects(
      () =>
        submitBookingFeedback(db, {
          booking_id: booking.booking_id,
          parent_id: 'PAR-SYN-999', // Wrong parent
          attended: true,
          understanding_rating: 4,
          tutor_rating: 5,
          homework_status: 'COMPLETED',
          parent_comment: 'Unauthorized parent',
        }),
      ApprovalAuthError,
    );

    await submitBookingFeedback(db, {
      booking_id: booking.booking_id,
      parent_id: 'PAR-SYN-001',
      attended: true,
      understanding_rating: 4,
      tutor_rating: 5,
      homework_status: 'COMPLETED',
      parent_comment: 'First valid feedback',
    });

    await assert.rejects(
      () =>
        submitBookingFeedback(db, {
          booking_id: booking.booking_id,
          parent_id: 'PAR-SYN-001',
          attended: true,
          understanding_rating: 4,
          tutor_rating: 5,
          homework_status: 'COMPLETED',
          parent_comment: 'Duplicate submission',
        }),
      DuplicateRecordError,
    );
  });

  it('logs FAILED on email delivery failure and rejects malformed LLM JSON output', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const { booking } = await createConfirmedBooking(db);

    const { feedback } = await submitBookingFeedback(db, {
      booking_id: booking.booking_id,
      attended: true,
      understanding_rating: 3,
      tutor_rating: 4,
      homework_status: 'PARTIAL',
      parent_comment: 'Needs extra practice.',
    });

    const failingMailer: EmailDispatcher = {
      send: () => Promise.reject(new EmailDeliveryError('Gmail SMTP/OAuth failure')),
    };

    await assert.rejects(
      () =>
        runProgressAgent(db, TEST_ENV, {
          feedbackId: feedback.feedback_id,
          eventId: 'EVT-FAIL-EMAIL-1',
          mailer: failingMailer,
        }),
      EmailDeliveryError,
    );

    const badLlm: StructuredLlmInvoker = () =>
      Promise.reject(new LlmOutputValidationError('Invalid progress report JSON'));

    await assert.rejects(
      () =>
        runProgressAgent(db, TEST_ENV, {
          feedbackId: feedback.feedback_id,
          eventId: 'EVT-FAIL-LLM-1',
          llmInvoker: badLlm,
        }),
      LlmOutputValidationError,
    );

    const logs = await db.agentLogs.listByPlayerId('PLR-SYN-001');
    const failedProgressLogs = logs.filter(
      (l) => l.agent_name === 'Progress Agent' && l.status === 'FAILED',
    );
    assert.equal(failedProgressLogs.length, 2);
  });
});
