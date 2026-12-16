import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { approveTutorOffer, issueApprovalToken } from '../src/agents/approvalGate.js';
import { runTutorMatchAgent } from '../src/agents/tutorMatchAgent.js';
import type { AppEnv } from '../src/config/env.js';
import { MockDataStoreAdapter, createDb } from '../src/db/index.js';
import { loadSeedFile, seedDatabase } from '../src/db/seed.js';
import { assertPlayerReadAccess } from '../src/middleware/auth.js';
import { HttpError } from '../src/middleware/errorHandler.js';

const TEST_ENV: AppEnv = {
  NODE_ENV: 'test',
  APP_BASE_URL: 'http://localhost:5173',
  API_PORT: 3001,
  APP_SESSION_SECRET: 'test-session-secret-1234',
  DATA_ADAPTER: 'mock',
};

describe('Phase 11 — Server-Side Role Authorization & Dashboard Scoping', () => {
  it('denies cross-parent player access and restricts tutors strictly to confirmed assigned students', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    // Parent PAR-SYN-001 can read PLR-SYN-001; PAR-SYN-002 must be rejected
    await assert.doesNotReject(() =>
      assertPlayerReadAccess(db, { role: 'parent', actorId: 'PAR-SYN-001' }, 'PLR-SYN-001'),
    );
    await assert.rejects(
      () =>
        assertPlayerReadAccess(db, { role: 'parent', actorId: 'PAR-SYN-002' }, 'PLR-SYN-001'),
      (err: unknown) => err instanceof HttpError && err.statusCode === 403,
    );

    // Before booking confirmation, tutor TUT-SYN-001 cannot access PLR-SYN-001
    await assert.rejects(
      () =>
        assertPlayerReadAccess(
          db,
          { role: 'tutor', actorId: 'TUT-SYN-001' },
          'PLR-SYN-001',
          { allowAssignedTutor: true },
        ),
      (err: unknown) => err instanceof HttpError && err.statusCode === 403,
    );

    // Create & confirm booking for PLR-SYN-001 with TUT-SYN-001
    const refDate = new Date('2026-12-14T10:00:00Z');
    const match = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      referenceDate: refDate,
    });
    assert.ok(match.offer);
    assert.equal(match.offer.tutor_id, 'TUT-SYN-001');

    const token = issueApprovalToken(TEST_ENV, {
      offer_id: match.offer.offer_id,
      parent_id: 'PAR-SYN-001',
      player_id: 'PLR-SYN-001',
      expires_at: match.offer.expires_at,
      now: refDate,
    });
    await approveTutorOffer(db, TEST_ENV, {
      offerId: match.offer.offer_id,
      approvalToken: token,
      now: refDate,
    });

    // Assigned tutor TUT-SYN-001 can now read PLR-SYN-001 academic profile/progress
    await assert.doesNotReject(() =>
      assertPlayerReadAccess(
        db,
        { role: 'tutor', actorId: 'TUT-SYN-001' },
        'PLR-SYN-001',
        { allowAssignedTutor: true },
      ),
    );

    // Assigned tutor is STILL denied football plans (allowAssignedTutor: false)
    await assert.rejects(
      () =>
        assertPlayerReadAccess(
          db,
          { role: 'tutor', actorId: 'TUT-SYN-001' },
          'PLR-SYN-001',
          { allowAssignedTutor: false },
        ),
      (err: unknown) => err instanceof HttpError && err.statusCode === 403,
    );

    // Unassigned tutor TUT-SYN-002 is still denied PLR-SYN-001
    await assert.rejects(
      () =>
        assertPlayerReadAccess(
          db,
          { role: 'tutor', actorId: 'TUT-SYN-002' },
          'PLR-SYN-001',
          { allowAssignedTutor: true },
        ),
      (err: unknown) => err instanceof HttpError && err.statusCode === 403,
    );
  });
});
