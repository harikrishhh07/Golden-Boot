import { createStableId, type AgentLogRecord, type GoldenBootsDb } from '../db/index.js';
import type { EventEnvelope } from './envelope.js';

export type LoggableAgentName = AgentLogRecord['agent_name'];

export interface RetryOptions {
  maxAttempts?: number;
  baseDelayMs?: number;
  shouldRetry?: (err: unknown) => boolean;
}

export async function withBoundedRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 150;
  const shouldRetry = options.shouldRetry ?? (() => true);

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts || !shouldRetry(err)) {
        throw err;
      }
      const delayMs = baseDelayMs * 2 ** (attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Strip any accidental bearer/key-like substrings and cap length
  return raw
    .replace(/(Bearer\s+[A-Za-z0-9._-]+|sk-[A-Za-z0-9_-]+|-----BEGIN[\s\S]*?END[^-]*-----)/gi, '[REDACTED]')
    .slice(0, 300);
}

export function formatEventOutputRef(eventId: string, ref?: string): string {
  return ref ? `evt:${eventId}|ref:${ref}` : `evt:${eventId}`;
}

export async function hasProcessedEvent(
  db: GoldenBootsDb,
  agentName: LoggableAgentName,
  envelope: EventEnvelope,
): Promise<boolean> {
  const existing = await db.agentLogs.listByPlayerId(envelope.player_id);
  const eventPrefix = `evt:${envelope.event_id}`;
  return existing.some(
    (log) =>
      log.agent_name === agentName &&
      log.event_name === envelope.event_name &&
      (log.status === 'SUCCESS' || log.status === 'SKIPPED_DUPLICATE') &&
      log.output_ref.startsWith(eventPrefix),
  );
}

export async function runWithAgentLogging<T>(
  db: GoldenBootsDb,
  agentName: LoggableAgentName,
  envelope: EventEnvelope,
  handler: () => Promise<{ result: T; outputRef?: string }>,
): Promise<{ duplicate: boolean; log: AgentLogRecord; result?: T }> {
  const startedAt = new Date().toISOString();
  const alreadyProcessed = await hasProcessedEvent(db, agentName, envelope);

  if (alreadyProcessed) {
    const duplicateLog = await db.agentLogs.create({
      execution_id: createStableId('EXE'),
      agent_name: agentName,
      event_name: envelope.event_name,
      player_id: envelope.player_id,
      correlation_id: envelope.correlation_id,
      status: 'SKIPPED_DUPLICATE',
      started_at: startedAt,
      completed_at: new Date().toISOString(),
      output_ref: formatEventOutputRef(envelope.event_id, 'duplicate'),
      error_summary: '',
    });
    return { duplicate: true, log: duplicateLog };
  }

  try {
    const { result, outputRef } = await handler();
    const successLog = await db.agentLogs.create({
      execution_id: createStableId('EXE'),
      agent_name: agentName,
      event_name: envelope.event_name,
      player_id: envelope.player_id,
      correlation_id: envelope.correlation_id,
      status: 'SUCCESS',
      started_at: startedAt,
      completed_at: new Date().toISOString(),
      output_ref: formatEventOutputRef(envelope.event_id, outputRef),
      error_summary: '',
    });
    return { duplicate: false, log: successLog, result };
  } catch (err) {
    await db.agentLogs.create({
      execution_id: createStableId('EXE'),
      agent_name: agentName,
      event_name: envelope.event_name,
      player_id: envelope.player_id,
      correlation_id: envelope.correlation_id,
      status: 'FAILED',
      started_at: startedAt,
      completed_at: new Date().toISOString(),
      output_ref: formatEventOutputRef(envelope.event_id),
      error_summary: sanitizeErrorMessage(err),
    });
    throw err;
  }
}
