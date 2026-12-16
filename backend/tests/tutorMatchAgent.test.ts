import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runTutorMatchAgent } from '../src/agents/tutorMatchAgent.js';
import { LlmOutputValidationError, type StructuredLlmInvoker } from '../src/ai/llmClient.js';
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

const REF_DATE = new Date('2026-12-14T10:00:00Z'); // Monday

describe('Phase 6 — Agent 2: Tutor Match Agent', () => {
  it('matches an eligible tutor, creates PENDING_PARENT_APPROVAL offer, emits TUTOR_OFFER_CREATED, and never confirms booking', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const outcome = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001', // Grade 8, weak in Algebra & Physics, trains TUE/THU/SAT
      referenceDate: REF_DATE,
    });

    assert.equal(outcome.matched, true);
    assert.ok(outcome.offer);
    assert.equal(outcome.offer.approval_status, 'PENDING_PARENT_APPROVAL');
    assert.equal(outcome.offer.tutor_id, 'TUT-SYN-001'); // Priya Nair teaches Algebra for Grade 8
    assert.equal(outcome.emitted_event?.event_name, 'TUTOR_OFFER_CREATED');
    assert.ok(outcome.decision_summary.eligibleTutorsFound >= 1);

    // Guardrail: zero bookings may be created by Tutor Match Agent
    assert.equal((await db.bookings.list()).length, 0);

    const logs = await db.agentLogs.listByPlayerId('PLR-SYN-001');
    assert.equal(logs[0]?.agent_name, 'Tutor Match Agent');
    assert.equal(logs[0]?.status, 'SUCCESS');
  });

  it('excludes tutor slots that conflict with football training schedule or existing bookings', async () => {
    const db = createDb(new MockDataStoreAdapter());

    await db.players.create({
      player_id: 'PLR-CONF-1',
      first_name: 'Leo',
      grade: 8,
      football_level: 'CLUB_INTERMEDIATE',
      training_slots: [
        { day: 'MON', start_time: '16:30', end_time: '18:30', timezone: 'UTC' },
      ],
      weak_subjects: ['Algebra'],
      strong_subjects: [],
      parent_id: 'PAR-CONF-1',
      consent_status: 'GRANTED',
      profile_status: 'ACTIVE',
    });

    await db.tutors.create({
      tutor_id: 'TUT-CONF-1',
      tutor_display_name: 'Conflict Tutor',
      subjects: ['Algebra'],
      grades_supported: [8],
      tutor_email: 'conflict@example.test',
      meeting_link: 'https://meet.example.test/conflict',
      active_status: 'ACTIVE',
    });

    // Slot 1 overlaps MON 16:30-18:30 training; Slot 2 is WED 17:00-18:00 (clear)
    await db.tutorAvailability.create({
      availability_id: 'AVL-CONF-1',
      tutor_id: 'TUT-CONF-1',
      day_of_week: 'MON',
      start_time: '17:00',
      end_time: '18:00',
      timezone: 'UTC',
    });
    await db.tutorAvailability.create({
      availability_id: 'AVL-CONF-2',
      tutor_id: 'TUT-CONF-1',
      day_of_week: 'WED',
      start_time: '17:00',
      end_time: '18:00',
      timezone: 'UTC',
    });

    const first = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-CONF-1',
      referenceDate: REF_DATE,
    });
    assert.equal(first.matched, true);
    assert.ok(first.proposed_slot?.startsWith('WED 17:00-18:00'));
    assert.ok(first.decision_summary.excludedTrainingConflict >= 1);

    // Now book that exact Wednesday slot for another player; Tutor Match must find zero slots!
    await db.bookings.create({
      booking_id: 'BKG-BLOCK-1',
      offer_id: 'OFF-OTHER-1',
      player_id: 'PLR-OTHER-9',
      tutor_id: 'TUT-CONF-1',
      start_at: first.offer?.proposed_start ?? '',
      end_at: first.offer?.proposed_end ?? '',
      booking_status: 'CONFIRMED',
      parent_approval_at: '2026-12-14T09:00:00Z',
    });

    const second = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-CONF-1',
      referenceDate: REF_DATE,
    });
    assert.equal(second.matched, false);
    assert.ok(second.decision_summary.excludedBookingConflict >= 1);
  });

  it('excludes tutors who do not support the player grade and handles no available tutor safely', async () => {
    const db = createDb(new MockDataStoreAdapter());

    await db.players.create({
      player_id: 'PLR-GRD-1',
      first_name: 'Aarav',
      grade: 6,
      football_level: 'DEVELOPMENT',
      training_slots: [
        { day: 'TUE', start_time: '17:00', end_time: '18:00', timezone: 'UTC' },
      ],
      weak_subjects: ['Calculus'],
      strong_subjects: [],
      parent_id: 'PAR-GRD-1',
      consent_status: 'GRANTED',
      profile_status: 'ACTIVE',
    });

    // Tutor teaches Calculus but only for grades 11-12
    await db.tutors.create({
      tutor_id: 'TUT-GRD-1',
      tutor_display_name: 'Senior Calculus Tutor',
      subjects: ['Calculus'],
      grades_supported: [11, 12],
      tutor_email: 'senior@example.test',
      meeting_link: 'https://meet.example.test/senior',
      active_status: 'ACTIVE',
    });
    await db.tutorAvailability.create({
      availability_id: 'AVL-GRD-1',
      tutor_id: 'TUT-GRD-1',
      day_of_week: 'MON',
      start_time: '17:00',
      end_time: '18:00',
      timezone: 'UTC',
    });

    const outcome = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-GRD-1',
      referenceDate: REF_DATE,
    });

    assert.equal(outcome.matched, false);
    assert.equal(outcome.decision_summary.excludedGradeUnsupported, 1);
    assert.equal((await db.matchOffers.list()).length, 0);
    assert.equal((await db.bookings.list()).length, 0);
  });

  it('protects against duplicate event_id and rejects malformed LLM match reasons', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const first = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      eventId: 'EVT-TM-DUP-1',
      correlationId: 'CORR-TM-DUP-1',
      referenceDate: REF_DATE,
    });
    assert.equal(first.duplicate, false);
    assert.equal(first.matched, true);

    const dup = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      eventId: 'EVT-TM-DUP-1',
      correlationId: 'CORR-TM-DUP-1',
      referenceDate: REF_DATE,
    });
    assert.equal(dup.duplicate, true);
    assert.equal((await db.matchOffers.listByPlayerId('PLR-SYN-001')).length, 1);

    const badLlm: StructuredLlmInvoker = () =>
      Promise.reject(new LlmOutputValidationError('Malformed match_reason JSON'));

    await assert.rejects(() =>
      runTutorMatchAgent(db, TEST_ENV, {
        playerId: 'PLR-SYN-001',
        eventId: 'EVT-TM-BADLLM-1',
        referenceDate: REF_DATE,
        llmInvoker: badLlm,
      }),
    );

    const logs = await db.agentLogs.listByPlayerId('PLR-SYN-001');
    assert.deepEqual(
      logs.map((l) => l.status),
      ['SUCCESS', 'SKIPPED_DUPLICATE', 'FAILED'],
    );
  });
});
