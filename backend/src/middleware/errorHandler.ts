import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import {
  ApprovalAuthError,
  InvalidOfferStateError,
  OfferExpiredError,
} from '../agents/approvalGate.js';
import { ClassAssistantBlockedError } from '../agents/classAssistant.js';
import { FootballSafetyGuardError } from '../agents/footballCoach.js';
import {
  ConsentRequiredError,
  ValidationInputError,
} from '../agents/profileAgent.js';
import { LlmOutputValidationError } from '../ai/llmClient.js';
import { ChildContactGuardError, EmailDeliveryError } from '../comms/mailer.js';
import {
  DataStoreError,
  DuplicateRecordError,
  RecordNotFoundError,
} from '../db/adapter.js';
import { N8nDispatchError, N8nNotConfiguredError } from '../events/n8nClient.js';
import type { ApiError } from '../types/contracts.js';

export class HttpError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function notFoundHandler(req: Request, res: Response<ApiError>): void {
  res.status(404).json({
    ok: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `No API route matches ${req.method} ${req.originalUrl}`,
    },
    timestamp: new Date().toISOString(),
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiError>,
  _next: NextFunction,
): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      ok: false,
      error: { code: err.code, message: err.message },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues
      .map((issue) => `${issue.path.join('.') || 'payload'}: ${issue.message}`)
      .join('; ');
    res.status(400).json({
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: details },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (
    err instanceof ApprovalAuthError ||
    err instanceof OfferExpiredError ||
    err instanceof InvalidOfferStateError ||
    err instanceof ClassAssistantBlockedError ||
    err instanceof FootballSafetyGuardError ||
    err instanceof ChildContactGuardError ||
    err instanceof EmailDeliveryError ||
    err instanceof ConsentRequiredError ||
    err instanceof ValidationInputError ||
    err instanceof LlmOutputValidationError ||
    err instanceof DuplicateRecordError ||
    err instanceof RecordNotFoundError ||
    err instanceof DataStoreError ||
    err instanceof N8nNotConfiguredError ||
    err instanceof N8nDispatchError
  ) {
    res.status(err.statusCode).json({
      ok: false,
      error: { code: err.code, message: err.message },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({
    ok: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
    },
    timestamp: new Date().toISOString(),
  });
}
