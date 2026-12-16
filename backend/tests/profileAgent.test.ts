import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ZodError } from 'zod';
import {
  ConsentRequiredError,
  ValidationInputError,
  normalizeTrainingSlots,
  registerParentAndPlayer,
  runProfileAgent,
} from '../src/agents/profileAgent.js';
import { LlmOutputValidationError, type StructuredLlmInvoker } from '../src/ai/llmClient.js';
import type { AppEnv } from '../src/config/env.js';
import { MockDataStoreAdapter, createDb } from '../src/db/index.js';

const TEST_ENV: AppEnv = {
  NODE_ENV: 'test',
  APP_BASE_URL: 'http://localhost:5173',
  API_PORT: 3001,
  APP_SESSION_SECRET: 'test-session-secret-1234',
  DATA_ADAPTER: 'mock',
};

describe('Phase 5 — Agent 1: Profile Agent', () => {
  it('registers parent + player with valid consent, normalizes slots, emits PLAYER_PROFILE_CREATED, and logs execution', async () => {
    const db = createDb(new MockDataStoreAdapter());

    const { parent, player } = await registerParentAndPlayer(db, {
      parent_name: 'Maya Vance (Synthetic)',
      parent_email: 'maya.phase5@example.test',
      first_name: 'Leo',
      grade: 8,
      football_level: 'Club Intermediate',
      training_slots: 'Tue 17:30-19:00, Thu 17:30-19:00',
      weak_subjects: 'Algebra, Physics, algebra',
      strong_subjects: 'English, History',
      consent_accepted: true,
    });

    assert.ok(parent.parent_id.startsWith('PAR-'));
    assert.equal(player.profile_status, 'DRAFT');
    assert.equal(player.football_level, 'CLUB_INTERMEDIATE');
    assert.deepEqual(player.weak_subjects, ['Algebra', 'Physics']);
    assert.equal(player.training_slots.length, 2);
    assert.equal(player.training_slots[0]?.day, 'TUE');

    const result = await runProfileAgent(db, TEST_ENV, {
      playerId: player.player_id,
    });

    assert.equal(result.duplicate, false);
    assert.equal(result.player.profile_status, 'ACTIVE');
    assert.equal(result.output?.summary_source, 'deterministic-template');
    assert.equal(result.emittedEvent?.event_name, 'PLAYER_PROFILE_CREATED');
    assert.equal(result.emittedEvent?.player_id, player.player_id);
    assert.equal(result.emittedEvent?.correlation_id, result.output?.correlation_id);

    const logs = await db.agentLogs.listByPlayerId(player.player_id);
    assert.equal(logs.length, 1);
    assert.equal(logs[0]?.agent_name, 'Profile Agent');
    assert.equal(logs[0]?.status, 'SUCCESS');
  });

  it('blocks registration and Profile Agent execution when parent consent is missing', async () => {
    const db = createDb(new MockDataStoreAdapter());

    await assert.rejects(
      () =>
        registerParentAndPlayer(db, {
          parent_name: 'Maya Vance',
          parent_email: 'noconsent@example.test',
          first_name: 'Leo',
          grade: 8,
          football_level: 'Development',
          training_slots: 'Mon 17:00-18:00',
          weak_subjects: 'Algebra',
          consent_accepted: false,
        }),
      ConsentRequiredError,
    );

    assert.equal((await db.players.list()).length, 0);
    assert.equal((await db.agentLogs.list()).length, 0);

    // Also block if a player record exists with PENDING consent
    await db.players.create({
      player_id: 'PLR-NOCONSENT-1',
      first_name: 'Leo',
      grade: 8,
      football_level: 'DEVELOPMENT',
      training_slots: [
        { day: 'MON', start_time: '17:00', end_time: '18:00', timezone: 'UTC' },
      ],
      weak_subjects: ['Algebra'],
      strong_subjects: [],
      parent_id: 'PAR-NOCONSENT-1',
      consent_status: 'PENDING',
      profile_status: 'DRAFT',
    });

    await assert.rejects(
      () => runProfileAgent(db, TEST_ENV, { playerId: 'PLR-NOCONSENT-1' }),
      ConsentRequiredError,
    );
    assert.equal((await db.agentLogs.list()).length, 0);
  });

  it('rejects missing required fields and malformed training slots', async () => {
    const db = createDb(new MockDataStoreAdapter());

    await assert.rejects(
      () =>
        registerParentAndPlayer(db, {
          parent_name: 'Maya Vance',
          parent_email: 'missing@example.test',
          first_name: '',
          grade: 8,
          football_level: 'Development',
          training_slots: 'Mon 17:00-18:00',
          weak_subjects: 'Algebra',
          consent_accepted: true,
        }),
      ZodError,
    );

    assert.throws(
      () => normalizeTrainingSlots('InvalidSlotFormat'),
      ValidationInputError,
    );
    assert.throws(
      () => normalizeTrainingSlots('Mon 19:00-17:00'),
      ValidationInputError,
    );
  });

  it('prevents duplicate processing with event_id idempotency and rejects malformed LLM JSON', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const { player } = await registerParentAndPlayer(db, {
      parent_name: 'Maya Vance',
      parent_email: 'idemp@example.test',
      first_name: 'Leo',
      grade: 9,
      football_level: 'Academy Elite',
      training_slots: 'Wed 18:00-19:30',
      weak_subjects: 'Chemistry',
      consent_accepted: true,
    });

    const validMockLlm: StructuredLlmInvoker = <T>() =>
      Promise.resolve({
        data: {
          profile_summary: 'Leo is a Grade 9 academy footballer seeking Chemistry support around Wed training.',
        } as T,
        source: 'llm' as const,
      });

    const first = await runProfileAgent(db, TEST_ENV, {
      playerId: player.player_id,
      eventId: 'EVT-FIXED-1234',
      correlationId: 'CORR-FIXED-1234',
      llmInvoker: validMockLlm,
    });
    assert.equal(first.duplicate, false);
    assert.equal(first.output?.summary_source, 'llm');

    const duplicate = await runProfileAgent(db, TEST_ENV, {
      playerId: player.player_id,
      eventId: 'EVT-FIXED-1234',
      correlationId: 'CORR-FIXED-1234',
      llmInvoker: validMockLlm,
    });
    assert.equal(duplicate.duplicate, true);

    const failingLlm: StructuredLlmInvoker = () =>
      Promise.reject(new LlmOutputValidationError('LLM returned invalid schema'));

    await assert.rejects(() =>
      runProfileAgent(db, TEST_ENV, {
        playerId: player.player_id,
        eventId: 'EVT-BAD-LLM-99',
        llmInvoker: failingLlm,
      }),
    );

    const logs = await db.agentLogs.listByPlayerId(player.player_id);
    assert.deepEqual(
      logs.map((l) => l.status),
      ['SUCCESS', 'SKIPPED_DUPLICATE', 'FAILED'],
    );
  });
});
