import { Router, type Request } from 'express';
import type { AppEnv } from '../config/env.js';
import { agentLogRecordSchema, type GoldenBootsDb } from '../db/index.js';
import { runWithAgentLogging } from '../events/agentLogger.js';
import { eventEnvelopeSchema } from '../events/envelope.js';
import { verifyWebhookRequest } from '../events/webhookAuth.js';
import { HttpError } from '../middleware/errorHandler.js';

function assertAuthenticatedWebhook(req: Request, appEnv: AppEnv): void {
  const providedSecret = req.header('x-gb-webhook-secret');
  const providedSignature = req.header('x-gb-signature');
  const rawBody = JSON.stringify(req.body ?? {});

  const check = verifyWebhookRequest({
    expectedSecret: appEnv.N8N_WEBHOOK_SECRET,
    providedSecretHeader: providedSecret,
    providedSignatureHeader: providedSignature,
    rawBody,
  });

  if (!check.valid) {
    throw new HttpError(401, 'WEBHOOK_UNAUTHORIZED', check.reason ?? 'Unauthorized webhook');
  }
}

export function createWebhooksRouter(db: GoldenBootsDb, appEnv: AppEnv): Router {
  const router = Router();

  router.post('/n8n/connectivity-test', async (req, res, next) => {
    try {
      assertAuthenticatedWebhook(req, appEnv);
      const envelope = eventEnvelopeSchema.parse(req.body);

      const outcome = await runWithAgentLogging(
        db,
        'Connectivity Test',
        envelope,
        () =>
          Promise.resolve({
            result: { validated: true },
            outputRef: 'webhook-connectivity-test',
          }),
      );

      res.json({
        ok: true,
        data: {
          duplicate: outcome.duplicate,
          execution_id: outcome.log.execution_id,
          event_id: envelope.event_id,
          correlation_id: envelope.correlation_id,
          status: outcome.log.status,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/n8n/agent-log', async (req, res, next) => {
    try {
      assertAuthenticatedWebhook(req, appEnv);
      const record = agentLogRecordSchema.parse(req.body);
      const created = await db.agentLogs.create(record);

      res.status(201).json({
        ok: true,
        data: created,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
