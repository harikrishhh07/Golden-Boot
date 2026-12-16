import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ZodError } from 'zod';
import {
  DuplicateRecordError,
  MockDataStoreAdapter,
  RecordNotFoundError,
  SHEET_TABS,
  createDb,
  deserializeRow,
  serializeRow,
} from '../src/db/index.js';
import { loadSeedFile, seedDatabase } from '../src/db/seed.js';

describe('Phase 3 Data Layer — Validation, Repositories & Seed', () => {
  it('loads and seeds 6 synthetic players and 6 synthetic tutors idempotently', async () => {
    const adapter = new MockDataStoreAdapter();
    const db = createDb(adapter);
    const seedData = await loadSeedFile();

    assert.equal(seedData.parents.length, 6);
    assert.equal(seedData.players.length, 6);
    assert.equal(seedData.tutors.length, 6);
    assert.ok(seedData.tutor_availability.length >= 12);

    const firstRun = await seedDatabase(db, seedData);
    assert.equal(firstRun.inserted.Players, 6);
    assert.equal(firstRun.inserted.Tutors, 6);

    // Re-running seed must skip duplicates safely without throwing
    const secondRun = await seedDatabase(db, seedData);
    assert.equal(secondRun.inserted.Players, 0);
    assert.equal(secondRun.skippedDuplicates.Players, 6);
    assert.equal(secondRun.skippedDuplicates.Tutors, 6);

    const activeTutors = await db.tutors.listActive();
    assert.equal(activeTutors.length, 6);
  });

  it('rejects out-of-range grades, missing timezone offsets, and invalid ratings', async () => {
    const db = createDb(new MockDataStoreAdapter());

    await assert.rejects(
      () =>
        db.players.create({
          player_id: 'PLR-TEST-1',
          first_name: 'Sam',
          grade: 5, // Below minimum grade 6
          football_level: 'DEVELOPMENT',
          training_slots: [
            { day: 'MON', start_time: '17:00', end_time: '18:00', timezone: 'UTC' },
          ],
          weak_subjects: ['Math'],
          strong_subjects: [],
          parent_id: 'PAR-TEST-1',
          consent_status: 'GRANTED',
          profile_status: 'ACTIVE',
        }),
      ZodError,
    );

    await assert.rejects(
      () =>
        db.parents.create({
          parent_id: 'PAR-TEST-1',
          parent_name: 'Alex Test',
          parent_email: 'alex@example.test',
          consent_timestamp: '2026-12-15T10:00:00', // Missing timezone offset
          consent_version: 'v1.0',
          account_status: 'ACTIVE',
        }),
      ZodError,
    );

    await assert.rejects(
      () =>
        db.feedback.create({
          feedback_id: 'FBK-TEST-1',
          booking_id: 'BKG-TEST-1',
          attended: true,
          understanding_rating: 6, // Max is 5
          tutor_rating: 5,
          homework_status: 'COMPLETED',
          parent_comment: 'Good session',
          submitted_at: '2026-12-15T10:00:00Z',
        }),
      ZodError,
    );
  });

  it('enforces duplicate detection for primary IDs, parent emails, offer bookings, and booking feedback', async () => {
    const db = createDb(new MockDataStoreAdapter());

    await db.parents.create({
      parent_id: 'PAR-DUP-1',
      parent_name: 'First Parent',
      parent_email: 'unique.parent@example.test',
      consent_timestamp: '2026-12-15T10:00:00Z',
      consent_version: 'v1.0',
      account_status: 'ACTIVE',
    });

    await assert.rejects(
      () =>
        db.parents.create({
          parent_id: 'PAR-DUP-2',
          parent_name: 'Duplicate Email Parent',
          parent_email: 'UNIQUE.PARENT@example.test',
          consent_timestamp: '2026-12-15T10:05:00Z',
          consent_version: 'v1.0',
          account_status: 'ACTIVE',
        }),
      DuplicateRecordError,
    );

    await db.bookings.create({
      booking_id: 'BKG-DUP-1',
      offer_id: 'OFF-DUP-1',
      player_id: 'PLR-SYN-001',
      tutor_id: 'TUT-SYN-001',
      start_at: '2026-12-18T17:00:00Z',
      end_at: '2026-12-18T18:00:00Z',
      booking_status: 'CONFIRMED',
      parent_approval_at: '2026-12-15T11:00:00Z',
    });

    await assert.rejects(
      () =>
        db.bookings.create({
          booking_id: 'BKG-DUP-2',
          offer_id: 'OFF-DUP-1', // Same offer_id must be rejected
          player_id: 'PLR-SYN-001',
          tutor_id: 'TUT-SYN-001',
          start_at: '2026-12-18T17:00:00Z',
          end_at: '2026-12-18T18:00:00Z',
          booking_status: 'CONFIRMED',
          parent_approval_at: '2026-12-15T11:01:00Z',
        }),
      DuplicateRecordError,
    );

    await db.feedback.create({
      feedback_id: 'FBK-DUP-1',
      booking_id: 'BKG-DUP-1',
      attended: true,
      understanding_rating: 4,
      tutor_rating: 5,
      homework_status: 'COMPLETED',
      parent_comment: 'Solid practice.',
      submitted_at: '2026-12-18T18:10:00Z',
    });

    await assert.rejects(
      () =>
        db.feedback.create({
          feedback_id: 'FBK-DUP-2',
          booking_id: 'BKG-DUP-1', // Duplicate feedback for same booking
          attended: true,
          understanding_rating: 4,
          tutor_rating: 5,
          homework_status: 'COMPLETED',
          parent_comment: 'Duplicate click.',
          submitted_at: '2026-12-18T18:10:05Z',
        }),
      DuplicateRecordError,
    );
  });

  it('supports CRUD updates across offers, reports, football plans, and agent logs', async () => {
    const db = createDb(new MockDataStoreAdapter());

    const offer = await db.matchOffers.create({
      offer_id: 'OFF-CRUD-1',
      player_id: 'PLR-SYN-001',
      tutor_id: 'TUT-SYN-001',
      subject: 'Algebra',
      proposed_start: '2026-12-18T17:00:00Z',
      proposed_end: '2026-12-18T18:00:00Z',
      match_score: 92,
      match_reason: 'No training overlap.',
      approval_status: 'PENDING_PARENT_APPROVAL',
      expires_at: '2026-12-17T17:00:00Z',
    });

    const updatedOffer = await db.matchOffers.update(offer.offer_id, {
      ...offer,
      approval_status: 'CONFIRMED',
    });
    assert.equal(updatedOffer.approval_status, 'CONFIRMED');

    await assert.rejects(
      () => db.matchOffers.update('OFF-MISSING', updatedOffer),
      RecordNotFoundError,
    );

    const report = await db.progressReports.create({
      report_id: 'RPT-CRUD-1',
      player_id: 'PLR-SYN-001',
      evidence_window: '2026-12-01 to 2026-12-15',
      strengths: ['Consistent attendance'],
      improvement_areas: ['Fractions speed'],
      next_steps: ['Complete 5 practice problems'],
      generated_at: '2026-12-15T18:00:00Z',
    });
    assert.equal((await db.progressReports.listByPlayerId('PLR-SYN-001')).length, 1);
    assert.equal((await db.progressReports.getById(report.report_id))?.report_id, 'RPT-CRUD-1');

    await db.footballPlans.create({
      plan_id: 'FBP-CRUD-1',
      player_id: 'PLR-SYN-001',
      week_start: '2026-12-14',
      drills: [{ day: 'MON', session: 'Wall pass touch work', duration_minutes: 20 }],
      wellbeing_tips: ['Hydrate before and after sessions'],
      rest_notes: 'Keep Tue/Thu recovery clear.',
      generated_at: '2026-12-15T18:00:00Z',
    });
    assert.equal((await db.footballPlans.listByPlayerId('PLR-SYN-001')).length, 1);

    await db.agentLogs.create({
      execution_id: 'EXE-CRUD-1',
      agent_name: 'Profile Agent',
      event_name: 'PLAYER_PROFILE_CREATED',
      player_id: 'PLR-SYN-001',
      correlation_id: 'CORR-1',
      status: 'SUCCESS',
      started_at: '2026-12-15T18:00:00Z',
      completed_at: '2026-12-15T18:00:01Z',
      output_ref: 'PLR-SYN-001',
      error_summary: '',
    });
    assert.equal((await db.agentLogs.listByCorrelationId('CORR-1')).length, 1);
  });

  it('round-trips Google Sheets cell serialization for complex JSON/number/boolean columns', () => {
    const samplePlayer = {
      player_id: 'PLR-SER-1',
      first_name: 'Leo',
      grade: 8,
      football_level: 'CLUB_INTERMEDIATE' as const,
      training_slots: [
        { day: 'TUE' as const, start_time: '17:30', end_time: '19:00', timezone: 'UTC' },
      ],
      weak_subjects: ['Algebra'],
      strong_subjects: ['English'],
      parent_id: 'PAR-SER-1',
      consent_status: 'GRANTED' as const,
      profile_status: 'ACTIVE' as const,
    };

    const row = serializeRow(SHEET_TABS.Players, samplePlayer);
    assert.equal(row.length, SHEET_TABS.Players.columns.length);
    const parsed = deserializeRow(SHEET_TABS.Players, row);
    assert.deepEqual(parsed, samplePlayer);
  });
});
