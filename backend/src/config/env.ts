import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present (local development); production injects env vars directly.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_BASE_URL: z.string().url().default('http://localhost:5173'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    APP_SESSION_SECRET: z
      .string()
      .min(16, 'APP_SESSION_SECRET must be at least 16 characters when provided')
      .default('dev-only-session-secret-change-me'),
    DATA_ADAPTER: z.enum(['mock', 'sheets']).default('mock'),
    N8N_BASE_URL: z.string().url().optional(),
    N8N_WEBHOOK_SECRET: z.string().min(1).optional(),
    GOOGLE_SHEET_ID: z.string().min(1).optional(),
    GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().email().optional(),
    GOOGLE_PRIVATE_KEY: z.string().min(1).optional(),
    LLM_API_KEY: z.string().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.DATA_ADAPTER === 'sheets') {
      if (!data.GOOGLE_SHEET_ID) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['GOOGLE_SHEET_ID'],
          message: 'GOOGLE_SHEET_ID is required when DATA_ADAPTER=sheets',
        });
      }
      if (!data.GOOGLE_SERVICE_ACCOUNT_EMAIL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['GOOGLE_SERVICE_ACCOUNT_EMAIL'],
          message: 'GOOGLE_SERVICE_ACCOUNT_EMAIL is required when DATA_ADAPTER=sheets',
        });
      }
      if (!data.GOOGLE_PRIVATE_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['GOOGLE_PRIVATE_KEY'],
          message: 'GOOGLE_PRIVATE_KEY is required when DATA_ADAPTER=sheets',
        });
      }
    }

    if (data.NODE_ENV === 'production' && data.APP_SESSION_SECRET === 'dev-only-session-secret-change-me') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['APP_SESSION_SECRET'],
        message: 'A real APP_SESSION_SECRET is required in production',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(rawEnv: NodeJS.ProcessEnv = process.env): AppEnv {
  const normalized = Object.fromEntries(
    Object.entries(rawEnv).map(([k, v]) => [k, v === '' ? undefined : v]),
  );
  const parsed = envSchema.safeParse(normalized);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return parsed.data;
}

export const env = loadEnv();
