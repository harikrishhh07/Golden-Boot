import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AppEnv } from '../src/config/env.js';
import { MockDataStoreAdapter, createDb } from '../src/db/index.js';
import {
  N8nNotConfiguredError,
  createEventEnvelope,
  createWebhookHeaders,
  dispatchEventToN8n,
  eventEnvelopeSchema,
  runWithAgentLogging,
  sanitizeErrorMessage,
  verifyWebhookRequest,
  withBoundedRetry,
} from '../src/events/index.js';

const TEST_ENV: AppEnv = {
  NODE_ENV: 'test',
  APP_BASE_URL: 'http://localhost:5173',
  API_PORT: 3001,
  APP_SESSION_SECRET: 'test-session-secret-1234',
  DATA_ADAPTER: 'mock',
  N8N_WEBHOOK_SECRET: 'super-secret-webhook-key',
};

describe('Phase 4 — Event Envelope, Webhook Auth, Agent_Logs & n8n Boundary', () => {
  it('validates strict event envelopes and rejects missing fields', () => {
    const valid = createEventEnvelope({
      eventName: 'CONNECTIVITY_TEST',
      playerId: 'PLR-SYN-001',
      payload: { synthetic: true },
    });

    assert.ok(valid.event_id.startsWith('EVT-'));
    assert.ok(valid.correlation_id.startsWith('CORR-'));
    assert.doesNotThrow(() => eventEnvelopeSchema.parse(valid));

    assert.throws(() =>
      eventEnvelopeSchema.parse({
        event_id: 'EVT-1234',
        event_name: 'CONNECTIVITY_TEST',
        created_at: '2026-12-15T18:00:00Z',
        // missing player_id, correlation_id, payload
      }),
    );
  });

  it('authenticates webhooks with secret header or HMAC signature and rejects invalid requests', () => {
    const rawBody = JSON.stringify({ hello: 'world' });
    const headers = createWebhookHeaders('super-secret-webhook-key', rawBody);

    const bySecret = verifyWebhookRequest({
      expectedSecret: TEST_ENV.N8N_WEBHOOK_SECRET,
      providedSecretHeader: headers['x-gb-webhook-secret'],
    });
    assert.equal(bySecret.valid, true);

    const byHmac = verifyWebhookRequest({
      expectedSecret: TEST_ENV.N8N_WEBHOOK_SECRET,
      providedSecretHeader: undefined,
      providedSignatureHeader: headers['x-gb-signature'],
      rawBody,
    });
    assert.equal(byHmac.valid, true);

    const invalid = verifyWebhookRequest({
      expectedSecret: TEST_ENV.N8N_WEBHOOK_SECRET,
      providedSecretHeader: 'wrong-secret',
    });
    assert.equal(invalid.valid, false);
  });

  it('logs SUCCESS, skips duplicate event_id as SKIPPED_DUPLICATE, and records sanitized FAILED errors', async () => {
    const db = createDb(new MockDataStoreAdapter());
    const envelope = createEventEnvelope({
      eventName: 'CONNECTIVITY_TEST',
      playerId: 'PLR-SYN-001',
      payload: { synthetic: true },
    });

    const first = await runWithAgentLogging(db, 'Connectivity Test', envelope, () =>
      Promise.resolve({ result: 'ok', outputRef: 'test-ref' }),
    );
    assert.equal(first.duplicate, false);
    assert.equal(first.log.status, 'SUCCESS');

    const duplicate = await runWithAgentLogging(db, 'Connectivity Test', envelope, () =>
      Promise.resolve({ result: 'should-not-run', outputRef: 'test-ref' }),
    );
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.log.status, 'SKIPPED_DUPLICATE');

    const failingEnvelope = createEventEnvelope({
      eventName: 'CONNECTIVITY_TEST',
      playerId: 'PLR-SYN-001',
      payload: { fail: true },
    });

    await assert.rejects(() =>
      runWithAgentLogging(db, 'Connectivity Test', failingEnvelope, () =>
        Promise.reject(new Error('Upstream failed with Bearer secret.token.123')),
      ),
    );

    const logs = await db.agentLogs.listByCorrelationId(failingEnvelope.correlation_id);
    assert.equal(logs.length, 1);
    assert.equal(logs[0]?.status, 'FAILED');
    assert.ok(logs[0]?.error_summary.includes('[REDACTED]'));
    assert.equal(logs[0]?.error_summary.includes('secret.token.123'), false);
  });

  it('retries transient failures up to maxAttempts and refuses unconfigured n8n dispatch', async () => {
    let attempts = 0;
    const result = await withBoundedRetry(
      () => {
        attempts += 1;
        if (attempts < 3) {
          return Promise.reject(new Error('Transient error'));
        }
        return Promise.resolve('recovered');
      },
      { maxAttempts: 3, baseDelayMs: 5 },
    );
    assert.equal(result, 'recovered');
    assert.equal(attempts, 3);

    const envelope = createEventEnvelope({
      eventName: 'CONNECTIVITY_TEST',
      playerId: 'PLR-SYN-001',
      payload: { synthetic: true },
    });

    await assert.rejects(
      () => dispatchEventToN8n(TEST_ENV, '/webhook/golden-boots/connectivity-test', envelope),
      N8nNotConfiguredError,
    );

    assert.equal(
      sanitizeErrorMessage(new Error('Key sk-abc123456 leaked')),
      'Key [REDACTED] leaked',
    );
  });
});
