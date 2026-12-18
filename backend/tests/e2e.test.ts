import assert from 'node:assert/strict';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { describe, it } from 'node:test';
import type express from 'express';
import { createApp } from '../src/app.js';
import type { AppEnv } from '../src/config/env.js';
import { MockDataStoreAdapter, createDb } from '../src/db/index.js';
import { loadSeedFile, seedDatabase } from '../src/db/seed.js';

const TEST_ENV: AppEnv = {
  NODE_ENV: 'test',
  APP_BASE_URL: 'http://localhost:5173',
  API_PORT: 3001,
  APP_SESSION_SECRET: 'test-session-secret-1234',
  DATA_ADAPTER: 'mock',
  N8N_WEBHOOK_SECRET: 'test-webhook-secret-1234',
};

class MockSocket extends Duplex {
  public chunks: Buffer[] = [];
  public override _read(): void {}
  public override _write(
    chunk: Buffer | string,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ): void {
    this.chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    callback();
  }
}

async function callApi<T = unknown>(
  app: express.Express,
  method: string,
  url: string,
  options: { headers?: Record<string, string>; body?: unknown } = {},
): Promise<{ status: number; json: T; headers: Record<string, string | string[] | undefined> }> {
  const bodyStr = options.body !== undefined ? JSON.stringify(options.body) : undefined;
  const socket = new MockSocket();
  const req = new IncomingMessage(socket as never);
  req.method = method;
  req.url = url;
  req.headers = {
    'content-type': 'application/json',
    ...(bodyStr !== undefined ? { 'content-length': String(Buffer.byteLength(bodyStr)) } : {}),
    ...Object.fromEntries(
      Object.entries(options.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
    ),
  };

  if (bodyStr !== undefined) {
    req.push(bodyStr);
  }
  req.push(null);

  const res = new ServerResponse(req);
  const chunks: Buffer[] = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = ((chunk: unknown, ...args: unknown[]) => {
    if (chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return (origWrite as (...a: unknown[]) => boolean)(chunk, ...args);
  }) as typeof res.write;

  await new Promise<void>((resolve, reject) => {
    res.end = ((chunk?: unknown, ...args: unknown[]) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const out = (origEnd as (...a: unknown[]) => ServerResponse)(chunk, ...args);
      resolve();
      return out;
    }) as typeof res.end;

    app(req as never, res as never, (err?: unknown) => {
      if (err) reject(err instanceof Error ? err : new Error(String(err)));
    });
  });

  const rawText = Buffer.concat(chunks).toString('utf8');
  return {
    status: res.statusCode,
    json: JSON.parse(rawText) as T,
    headers: res.getHeaders(),
  };
}

describe('Phase 12 — End-to-End HTTP Journey & Safety Matrix', () => {
  it('completes the full five-agent parent journey end-to-end over HTTP routes', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const seed = await loadSeedFile();
    await seedDatabase(db, seed);
    const app = createApp({ db, env: TEST_ENV });

    // Security headers check
    const healthRes = await callApi<{ ok: boolean; data: { status: string } }>(
      app,
      'GET',
      '/api/health',
    );
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(healthRes.headers['x-frame-options'], 'DENY');

    // 1. Missing consent is blocked
    const noConsent = await callApi<{ ok: boolean; error: { code: string } }>(
      app,
      'POST',
      '/api/players',
      {
        body: {
          parent_name: 'Jordan Test',
          parent_email: 'jordan.e2e@example.test',
          first_name: 'Kai',
          grade: 8,
          football_level: 'Club Intermediate',
          training_slots: 'Tue 17:30-19:00',
          weak_subjects: 'Algebra',
          consent_accepted: false,
        },
      },
    );
    assert.equal(noConsent.status, 403);
    assert.equal(noConsent.json.error.code, 'CONSENT_REQUIRED');

    // 2. Valid registration triggers Profile Agent and emits PLAYER_PROFILE_CREATED
    const reg = await callApi<{
      ok: boolean;
      data: {
        parent: { parent_id: string };
        player: { player_id: string; profile_status: string };
        emitted_event: { event_name: string; correlation_id: string };
      };
    }>(app, 'POST', '/api/players', {
      body: {
        parent_name: 'Jordan Test',
        parent_email: 'jordan.e2e@example.test',
        first_name: 'Kai',
        grade: 8,
        football_level: 'Club Intermediate',
        training_slots: 'Tue 17:30-19:00, Thu 17:30-19:00',
        weak_subjects: 'Algebra',
        strong_subjects: 'English',
        consent_accepted: true,
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.data.player.profile_status, 'ACTIVE');
    assert.equal(reg.json.data.emitted_event.event_name, 'PLAYER_PROFILE_CREATED');
    const playerId = reg.json.data.player.player_id;
    const parentId = reg.json.data.parent.parent_id;

    // 3. Tutor Match Agent proposes PENDING_PARENT_APPROVAL offer with zero bookings
    const initialMatch = await callApi<{
      ok: boolean;
      data: {
        matched: boolean;
        offer: { offer_id: string; approval_status: string; tutor_id: string };
        approval_token: string;
      };
    }>(app, 'POST', '/api/agents/tutor-match', {
      body: { player_id: playerId },
    });
    assert.equal(initialMatch.status, 200);
    assert.equal(initialMatch.json.data.matched, true);
    assert.equal(initialMatch.json.data.offer.approval_status, 'PENDING_PARENT_APPROVAL');

    // 3b. Parent rejects initial offer -> zero bookings created & alternative match proposed
    const rejected = await callApi<{
      ok: boolean;
      data: {
        offer: { approval_status: string };
        alternativeMatch: {
          matched: boolean;
          offer: { offer_id: string; approval_status: string; tutor_id: string };
        };
      };
    }>(app, 'POST', `/api/offers/${initialMatch.json.data.offer.offer_id}/reject`, {
      body: { approval_token: initialMatch.json.data.approval_token },
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.json.data.offer.approval_status, 'REJECTED');
    assert.equal(rejected.json.data.alternativeMatch.matched, true);

    const offersList = await callApi<{
      ok: boolean;
      data: { offer_id: string; approval_status: string; approval_token: string | null }[];
    }>(app, 'GET', `/api/offers?playerId=${playerId}`, {
      headers: { 'x-gb-role': 'parent', 'x-gb-actor-id': parentId },
    });
    assert.equal(offersList.status, 200);
    const pendingAlt = offersList.json.data.find(
      (o) => o.approval_status === 'PENDING_PARENT_APPROVAL',
    );
    assert.ok(pendingAlt?.approval_token);
    const offerId = pendingAlt.offer_id;
    const token = pendingAlt.approval_token;
    const tutorId = rejected.json.data.alternativeMatch.offer.tutor_id;

    // Verify 0 bookings before approval
    const preBookings = await callApi<{ ok: boolean; data: unknown[] }>(
      app,
      'GET',
      `/api/bookings?playerId=${playerId}`,
    );
    assert.equal(preBookings.json.data.length, 0);

    // 4. Parent approves offer -> CONFIRMED booking + Class Assistant confirmation
    const approved = await callApi<{
      ok: boolean;
      data: {
        booking: { booking_id: string; booking_status: string };
        class_assistant: { message_id: string; reminder_status: string };
      };
    }>(app, 'POST', `/api/offers/${offerId}/approve`, {
      body: { approval_token: token },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.json.data.booking.booking_status, 'CONFIRMED');
    assert.equal(approved.json.data.class_assistant.reminder_status, 'SCHEDULED');
    const bookingId = approved.json.data.booking.booking_id;

    // 5. Replayed approval token is rejected (409)
    const replay = await callApi<{ ok: boolean; error: { code: string } }>(
      app,
      'POST',
      `/api/offers/${offerId}/approve`,
      { body: { approval_token: token } },
    );
    assert.equal(replay.status, 409);

    // 6. Feedback submission -> Progress Agent creates report; duplicate rejected (409)
    const feedbackRes = await callApi<{
      ok: boolean;
      data: {
        progress_agent: { report: { report_id: string } };
      };
    }>(app, 'POST', '/api/feedback', {
      body: {
        booking_id: bookingId,
        parent_id: parentId,
        attended: true,
        understanding_rating: 5,
        tutor_rating: 5,
        homework_status: 'COMPLETED',
        parent_comment: 'Strong session on linear equations.',
      },
    });
    assert.equal(feedbackRes.status, 201);
    assert.ok(feedbackRes.json.data.progress_agent.report.report_id.startsWith('RPT-'));

    const dupFeedback = await callApi(app, 'POST', '/api/feedback', {
      body: {
        booking_id: bookingId,
        parent_id: parentId,
        attended: true,
        understanding_rating: 5,
        tutor_rating: 5,
        homework_status: 'COMPLETED',
        parent_comment: 'Duplicate click.',
      },
    });
    assert.equal(dupFeedback.status, 409);

    // 7. Football Coach generates weekly plan + pain escalation check
    const footballRes = await callApi<{
      ok: boolean;
      data: { pain_escalation_triggered: boolean; plan: { plan_id: string } };
    }>(app, 'POST', '/api/agents/football-coach', {
      body: { player_id: playerId, parent_goals: 'First-touch passing' },
    });
    assert.equal(footballRes.status, 200);
    assert.equal(footballRes.json.data.pain_escalation_triggered, false);

    const painRes = await callApi<{
      ok: boolean;
      data: { pain_escalation_triggered: boolean };
    }>(app, 'POST', '/api/agents/football-coach', {
      body: { player_id: playerId, parent_goals: 'Knee pain reported' },
    });
    assert.equal(painRes.status, 200);
    assert.equal(painRes.json.data.pain_escalation_triggered, true);

    // 8. Role authorization checks (tutor dashboard scoped; unassigned student & football denied)
    const tutorDash = await callApi<{
      ok: boolean;
      data: { assignments: { booking_id: string }[]; authorized_reports: unknown[] };
    }>(app, 'GET', `/api/tutors/${tutorId}/dashboard`, {
      headers: { 'x-gb-role': 'tutor', 'x-gb-actor-id': tutorId },
    });
    assert.equal(tutorDash.status, 200);
    assert.equal(tutorDash.json.data.assignments.length, 1);
    assert.equal(tutorDash.json.data.authorized_reports.length, 1);

    const tutorFootballDenied = await callApi(app, 'GET', `/api/football/${playerId}`, {
      headers: { 'x-gb-role': 'tutor', 'x-gb-actor-id': tutorId },
    });
    assert.equal(tutorFootballDenied.status, 403);

    const wrongTutorDenied = await callApi(app, 'GET', `/api/progress/${playerId}`, {
      headers: { 'x-gb-role': 'tutor', 'x-gb-actor-id': 'TUT-SYN-006' },
    });
    assert.equal(wrongTutorDenied.status, 403);

    const tutorOffersDenied = await callApi(app, 'GET', `/api/offers?playerId=${playerId}`, {
      headers: { 'x-gb-role': 'tutor', 'x-gb-actor-id': tutorId },
    });
    assert.equal(tutorOffersDenied.status, 403);

    // 9. Agent Control Center reports all 5 named agents as SUCCESS
    const statusRes = await callApi<{
      ok: boolean;
      data: { agents: { agent_name: string; status: string }[] };
    }>(app, 'GET', '/api/agents/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.json.data.agents.length, 7);
    assert.ok(statusRes.json.data.agents.every((a) => a.status === 'SUCCESS'));
  });
});
