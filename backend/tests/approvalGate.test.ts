import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ApprovalAuthError,
  InvalidOfferStateError,
  OfferExpiredError,
  approveTutorOffer,
  issueApprovalToken,
  rejectTutorOffer,
} from '../src/agents/approvalGate.js';
import { runTutorMatchAgent } from '../src/agents/tutorMatchAgent.js';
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

describe('Phase 7 — Parent Approval Gate & Booking State Machine', () => {
  it('ensures no booking is confirmed before parent approval, and confirms once with valid token', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const match = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      referenceDate: REF_DATE,
    });
    assert.equal(match.matched, true);
    assert.ok(match.offer);
    assert.equal(match.offer.approval_status, 'PENDING_PARENT_APPROVAL');
    assert.equal((await db.bookings.list()).length, 0);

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
      now: new Date('2026-12-14T11:00:00Z'),
    });

    assert.equal(approved.offer.approval_status, 'CONFIRMED');
    assert.equal(approved.booking.booking_status, 'CONFIRMED');
    assert.equal(approved.booking.parent_approval_at, '2026-12-14T11:00:00.000Z');
    assert.equal(approved.bookingConfirmedEvent.event_name, 'BOOKING_CONFIRMED');

    // Replay / duplicate click with same token must fail and never create a second booking
    await assert.rejects(
      () =>
        approveTutorOffer(db, TEST_ENV, {
          offerId: match.offer.offer_id,
          approvalToken: token,
          now: new Date('2026-12-14T11:01:00Z'),
        }),
      InvalidOfferStateError,
    );
    assert.equal((await db.bookings.list()).length, 1);
  });

  it('rejects unauthorized parent tokens and tampered signatures without confirming any booking', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const match = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      referenceDate: REF_DATE,
    });
    assert.ok(match.offer);

    // Token issued for wrong parent (PAR-SYN-002 instead of PAR-SYN-001)
    const wrongParentToken = issueApprovalToken(TEST_ENV, {
      offer_id: match.offer.offer_id,
      parent_id: 'PAR-SYN-002',
      player_id: 'PLR-SYN-001',
      expires_at: match.offer.expires_at,
      now: REF_DATE,
    });

    await assert.rejects(
      () =>
        approveTutorOffer(db, TEST_ENV, {
          offerId: match.offer.offer_id,
          approvalToken: wrongParentToken,
          now: REF_DATE,
        }),
      ApprovalAuthError,
    );

    await assert.rejects(
      () =>
        approveTutorOffer(db, TEST_ENV, {
          offerId: match.offer.offer_id,
          approvalToken: `${wrongParentToken}tamper`,
          now: REF_DATE,
        }),
      ApprovalAuthError,
    );

    assert.equal((await db.bookings.list()).length, 0);
    const unchangedOffer = await db.matchOffers.getById(match.offer.offer_id);
    assert.equal(unchangedOffer?.approval_status, 'PENDING_PARENT_APPROVAL');
  });

  it('rejects expired approval tokens and transitions expired offers safely without booking', async () => {
    const db = createDb(new MockDataStoreAdapter());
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

    // Attempt approval 72 hours later (past 48h expiry)
    const afterExpiry = new Date(REF_DATE.getTime() + 72 * 3_600_000);
    await assert.rejects(
      () =>
        approveTutorOffer(db, TEST_ENV, {
          offerId: match.offer.offer_id,
          approvalToken: token,
          now: afterExpiry,
        }),
      OfferExpiredError,
    );

    assert.equal((await db.bookings.list()).length, 0);
  });

  it('rejects offer, creates zero bookings, and requests an alternative eligible match', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);

    const initial = await runTutorMatchAgent(db, TEST_ENV, {
      playerId: 'PLR-SYN-001',
      referenceDate: REF_DATE,
    });
    assert.ok(initial.offer);
    const player = await db.players.getById('PLR-SYN-001');
    assert.ok(player);

    const token = issueApprovalToken(TEST_ENV, {
      offer_id: initial.offer.offer_id,
      parent_id: player.parent_id,
      player_id: player.player_id,
      expires_at: initial.offer.expires_at,
      now: REF_DATE,
    });

    const rejection = await rejectTutorOffer(db, TEST_ENV, {
      offerId: initial.offer.offer_id,
      approvalToken: token,
      now: new Date('2026-12-14T11:30:00Z'),
    });

    assert.equal(rejection.offer.approval_status, 'REJECTED');
    assert.equal((await db.bookings.list()).length, 0);
    assert.equal(rejection.alternativeMatch.matched, true);
    assert.ok(rejection.alternativeMatch.offer);
    assert.notEqual(
      rejection.alternativeMatch.offer.offer_id,
      initial.offer.offer_id,
    );
    assert.notEqual(
      rejection.alternativeMatch.offer.proposed_start,
      initial.offer.proposed_start,
    );
    assert.equal(
      rejection.alternativeMatch.offer.approval_status,
      'PENDING_PARENT_APPROVAL',
    );
  });
});
