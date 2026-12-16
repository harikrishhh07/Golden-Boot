import { randomUUID } from 'node:crypto';
import { withBoundedRetry } from '../events/agentLogger.js';

export class EmailDeliveryError extends Error {
  public readonly code = 'EMAIL_DELIVERY_FAILED';
  public readonly statusCode = 502;

  constructor(message: string) {
    super(message);
    this.name = 'EmailDeliveryError';
  }
}

export class ChildContactGuardError extends Error {
  public readonly code = 'CHILD_CONTACT_PROHIBITED';
  public readonly statusCode = 403;

  constructor(message: string) {
    super(message);
    this.name = 'ChildContactGuardError';
  }
}

export interface ParentMediatedEmail {
  parentEmail: string;
  to: readonly string[];
  cc?: readonly string[];
  subject: string;
  textBody: string;
  idempotencyKey: string;
}

export interface EmailDispatchResult {
  message_id: string;
  delivery_mode: 'simulated-outbox' | 'gmail-webhook';
  to: readonly string[];
  cc: readonly string[];
  sent_at: string;
}

export interface EmailDispatcher {
  send(message: ParentMediatedEmail): Promise<EmailDispatchResult>;
}

export function assertParentMediatedEmail(message: ParentMediatedEmail): void {
  const parentNorm = message.parentEmail.trim().toLowerCase();
  if (!parentNorm || !parentNorm.includes('@')) {
    throw new ChildContactGuardError('Valid parentEmail is required for all communications');
  }

  const allRecipients = [...message.to, ...(message.cc ?? [])].map((e) =>
    e.trim().toLowerCase(),
  );

  if (allRecipients.length === 0) {
    throw new ChildContactGuardError('Email must have at least one parent recipient');
  }

  if (!allRecipients.includes(parentNorm)) {
    throw new ChildContactGuardError(
      'Parent must always be included in "to" or "cc" for parent-mediated communication',
    );
  }
}

export class SimulatedOutboxMailer implements EmailDispatcher {
  public readonly sentMessages: (ParentMediatedEmail & EmailDispatchResult)[] = [];
  private readonly sentKeys = new Set<string>();

  public async send(message: ParentMediatedEmail): Promise<EmailDispatchResult> {
    assertParentMediatedEmail(message);

    if (this.sentKeys.has(message.idempotencyKey)) {
      const existing = this.sentMessages.find(
        (m) => m.idempotencyKey === message.idempotencyKey,
      );
      if (existing) {
        return {
          message_id: existing.message_id,
          delivery_mode: existing.delivery_mode,
          to: existing.to,
          cc: existing.cc,
          sent_at: existing.sent_at,
        };
      }
    }

    const result: EmailDispatchResult = await withBoundedRetry(
      () =>
        Promise.resolve({
          message_id: `MSG-${randomUUID().slice(0, 10).toUpperCase()}`,
          delivery_mode: 'simulated-outbox' as const,
          to: [...message.to],
          cc: [...(message.cc ?? [])],
          sent_at: new Date().toISOString(),
        }),
      { maxAttempts: 2, baseDelayMs: 50 },
    );

    this.sentKeys.add(message.idempotencyKey);
    this.sentMessages.push({ ...message, ...result });
    return result;
  }
}

export const defaultOutboxMailer = new SimulatedOutboxMailer();
