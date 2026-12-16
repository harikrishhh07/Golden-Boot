import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FootballSafetyGuardError,
  runFootballCoach,
} from '../src/agents/footballCoach.js';
import { LlmOutputValidationError } from '../src/ai/llmClient.js';
import type { StructuredLlmInvoker } from '../src/ai/llmClient.js';
import { SimulatedOutboxMailer } from '../src/comms/mailer.js';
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

describe('Phase 10 — Agent 5: Football Coach & Child Safety Guardrails', () => {
  it('generates safe weekly plan strictly on non-training days, notifies parent, and emits FOOTBALL_PLAN_CREATED', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);
    const mailer = new SimulatedOutboxMailer();

    // PLR-SYN-001 trains TUE, THU, SAT
    const result = await runFootballCoach(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      weekStart: '2026-12-14',
      parentGoals: 'Improve first-touch scanning and hydration.',
      mailer,
    });

    assert.equal(result.duplicate, false);
    assert.equal(result.pain_escalation_triggered, false);
    assert.ok(result.plan);
    assert.equal(result.emitted_event?.event_name, 'FOOTBALL_PLAN_CREATED');
    assert.equal(result.emitted_event?.payload.week_start, '2026-12-14');
    assert.equal(result.emitted_event?.payload.player_first_name, 'Leo');
    assert.equal(result.emitted_event?.payload.parent_email, 'maya.vance.syn@example.test');

    const occupiedDays = new Set(['TUE', 'THU', 'SAT']);
    for (const drill of result.plan.drills) {
      assert.equal(
        occupiedDays.has(drill.day),
        false,
        `Drill scheduled on occupied training day ${drill.day}`,
      );
    }

    assert.ok(result.structured_output?.safety_notice.toLowerCase().includes('doctor'));
    assert.equal(mailer.sentMessages.length, 1);
    assert.equal(mailer.sentMessages[0]?.to[0], 'maya.vance.syn@example.test');
  });

  it('triggers safe rest-first escalation when pain or injury is mentioned (no diagnosis/treatment)', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);
    const mailer = new SimulatedOutboxMailer();

    const result = await runFootballCoach(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      parentGoals: 'Leo mentioned ankle pain after Saturday match.',
      mailer,
    });

    assert.equal(result.pain_escalation_triggered, true);
    assert.equal(result.plan_source, 'safety-escalation');
    const notice = result.structured_output?.safety_notice.toLowerCase() ?? '';
    assert.ok(notice.includes('parent'));
    assert.ok(notice.includes('doctor') || notice.includes('physiotherapist'));
    assert.equal(notice.includes('ibuprofen'), false);
    assert.ok(result.plan?.drills.every((d) => d.session.toLowerCase().includes('rest')));
  });

  it('uses the vetted deterministic plan when LLM output fails schema validation', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const invalidLlm: StructuredLlmInvoker = () =>
      Promise.reject(
        new LlmOutputValidationError(
          'LLM output failed schema validation: Array must contain at most 4 element(s)',
        ),
      );

    const result = await runFootballCoach(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      parentGoals: 'Improve first-touch scanning and hydration.',
      llmInvoker: invalidLlm,
    });

    assert.equal(result.plan_source, 'vetted-deterministic');
    assert.ok(result.plan);
    assert.ok(result.structured_output);
    assert.ok(result.structured_output.drills.length <= 4);
    assert.equal((await db.footballPlans.listByPlayerId('PLR-SYN-001')).length, 1);
  });

  it('blocks unsafe LLM output prescribing supplements, medication, or overloading training days', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const unsafeMedicalLlm: StructuredLlmInvoker = <T>() =>
      Promise.resolve({
        data: {
          weekly_focus: 'Recovery with supplements',
          drills: [{ day: 'MON', session: 'Light ball mastery', duration_minutes: 20 }],
          general_wellbeing_tips: [
            'Take creatine supplement after practice.',
            'Hydrate with water daily.',
          ],
          rest_notes: 'Keep rest days open.',
          safety_notice: 'Tell a parent and consult a qualified doctor if pain happens.',
        } as T,
        source: 'llm' as const,
      });

    await assert.rejects(
      () =>
        runFootballCoach(db, TEST_ENV, {
          playerId: 'PLR-SYN-001',
          eventId: 'EVT-FC-UNSAFE-1',
          llmInvoker: unsafeMedicalLlm,
        }),
      FootballSafetyGuardError,
    );

    const overloadLlm: StructuredLlmInvoker = <T>() =>
      Promise.resolve({
        data: {
          weekly_focus: 'Extra speed drills',
          drills: [{ day: 'TUE', session: 'Extra sprint session on training day', duration_minutes: 30 }],
          general_wellbeing_tips: ['Hydrate well.', 'Sleep 8-9 hours nightly.'],
          rest_notes: 'Train hard.',
          safety_notice: 'Tell a parent and consult a doctor if pain occurs.',
        } as T,
        source: 'llm' as const,
      });

    await assert.rejects(
      () =>
        runFootballCoach(db, TEST_ENV, {
          playerId: 'PLR-SYN-001',
          eventId: 'EVT-FC-OVERLOAD-1',
          llmInvoker: overloadLlm,
        }),
      FootballSafetyGuardError,
    );

    assert.equal((await db.footballPlans.listByPlayerId('PLR-SYN-001')).length, 0);
  });

  it('prevents duplicate weekly plan creation with event_id idempotency', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const first = await runFootballCoach(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      eventId: 'EVT-FC-DUP-1',
    });
    assert.equal(first.duplicate, false);

    const dup = await runFootballCoach(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      eventId: 'EVT-FC-DUP-1',
    });
    assert.equal(dup.duplicate, true);
    assert.equal((await db.footballPlans.listByPlayerId('PLR-SYN-001')).length, 1);
  });
});
