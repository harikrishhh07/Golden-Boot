import { Router } from 'express';
import { env } from '../config/env.js';
import type { ApiSuccess, HealthStatus } from '../types/contracts.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const payload: ApiSuccess<HealthStatus> = {
    ok: true,
    data: {
      service: 'golden-boots-api',
      status: 'healthy',
      phase: 'phase-1-foundation',
      dataAdapter: env.DATA_ADAPTER,
      integrations: {
        n8nConfigured: Boolean(env.N8N_BASE_URL && env.N8N_WEBHOOK_SECRET),
        sheetsConfigured: Boolean(
          env.GOOGLE_SHEET_ID && env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_PRIVATE_KEY,
        ),
        llmConfigured: Boolean(env.LLM_API_KEY),
      },
    },
    timestamp: new Date().toISOString(),
  };

  res.json(payload);
});
