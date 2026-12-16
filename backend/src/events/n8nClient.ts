import type { AppEnv } from '../config/env.js';
import { withBoundedRetry } from './agentLogger.js';
import type { EventEnvelope } from './envelope.js';
import { createWebhookHeaders } from './webhookAuth.js';

export class N8nNotConfiguredError extends Error {
  public readonly code = 'N8N_NOT_CONFIGURED';
  public readonly statusCode = 503;

  constructor(message = 'N8N_BASE_URL and N8N_WEBHOOK_SECRET must be configured on the server') {
    super(message);
    this.name = 'N8nNotConfiguredError';
  }
}

export class N8nDispatchError extends Error {
  public readonly code = 'N8N_DISPATCH_FAILED';
  public readonly statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'N8nDispatchError';
    this.statusCode = statusCode;
  }
}

export interface N8nDispatchResult {
  status: number;
  body: unknown;
}

export async function dispatchEventToN8n(
  appEnv: AppEnv,
  webhookPath: string,
  envelope: EventEnvelope,
): Promise<N8nDispatchResult> {
  if (!appEnv.N8N_BASE_URL || !appEnv.N8N_WEBHOOK_SECRET) {
    throw new N8nNotConfiguredError();
  }

  const base = appEnv.N8N_BASE_URL.replace(/\/+$/, '');
  const normalizedPath = webhookPath.startsWith('/') ? webhookPath : `/${webhookPath}`;
  const targetUrl = `${base}${normalizedPath}`;
  const rawBody = JSON.stringify(envelope);
  const headers = createWebhookHeaders(appEnv.N8N_WEBHOOK_SECRET, rawBody);

  return withBoundedRetry(
    async () => {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: rawBody,
      });

      const text = await response.text();
      let parsedBody: unknown = text;
      try {
        parsedBody = text ? (JSON.parse(text) as unknown) : {};
      } catch {
        // Keep raw text when n8n responds with non-JSON
      }

      if (!response.ok) {
        throw new N8nDispatchError(
          `n8n webhook ${normalizedPath} returned HTTP ${String(response.status)}`,
          response.status >= 500 ? 502 : response.status,
        );
      }

      return {
        status: response.status,
        body: parsedBody,
      };
    },
    {
      maxAttempts: 3,
      baseDelayMs: 200,
      shouldRetry: (err) => !(err instanceof N8nDispatchError && err.statusCode < 500),
    },
  );
}
