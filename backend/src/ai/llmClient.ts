import type { z } from 'zod';
import { withBoundedRetry } from '../events/agentLogger.js';

export interface StructuredLlmRequest<T> {
  apiKey: string | undefined;
  systemPrompt: string;
  userPrompt: string;
  outputSchema: z.ZodType<T>;
  model?: string;
}

export interface StructuredLlmResponse<T> {
  data: T;
  source: 'llm';
}

export class LlmOutputValidationError extends Error {
  public readonly code = 'LLM_OUTPUT_INVALID';
  public readonly statusCode = 502;

  constructor(message: string) {
    super(message);
    this.name = 'LlmOutputValidationError';
  }
}

export type StructuredLlmInvoker = <T>(
  req: StructuredLlmRequest<T>,
) => Promise<StructuredLlmResponse<T>>;

const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_FALLBACK_MODELS = [
  'openai/gpt-oss-20b',
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'llama-3.3-70b-versatile',
] as const;
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  }
  return trimmed;
}

async function requestGroqCompletionText<T>(
  req: StructuredLlmRequest<T>,
  apiKey: string,
): Promise<string> {
  const preferred = req.model && !req.model.startsWith('gemini') ? req.model : undefined;
  const candidates = preferred
    ? [preferred, ...GROQ_FALLBACK_MODELS.filter((m) => m !== preferred)]
    : [...GROQ_FALLBACK_MODELS];

  let lastError: Error | null = null;
  for (const model of candidates) {
    const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${req.systemPrompt}\n\nRespond ONLY with a valid JSON object matching the requested schema.`,
          },
          {
            role: 'user',
            content: req.userPrompt,
          },
        ],
      }),
    });

    if (response.status === 404) {
      const errBody = await response.text();
      lastError = new Error(`Groq LLM API HTTP 404 (${model}): ${errBody.slice(0, 200)}`);
      continue;
    }

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Groq LLM API HTTP ${String(response.status)}: ${errBody.slice(0, 200)}`);
    }

    const json = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = json.choices?.[0]?.message?.content;
    if (!text) {
      throw new LlmOutputValidationError('LLM returned an empty response');
    }
    return extractJsonText(text);
  }

  throw lastError ?? new Error('No available Groq model succeeded');
}

async function requestStructuredCompletionText<T>(req: StructuredLlmRequest<T>): Promise<string> {
  const apiKey = req.apiKey ?? '';
  if (apiKey.startsWith('gsk_')) {
    return requestGroqCompletionText(req, apiKey);
  }

  const model = req.model ?? DEFAULT_GEMINI_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: req.systemPrompt }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: req.userPrompt }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(`LLM API HTTP ${String(response.status)}: ${errBody.slice(0, 200)}`);
  }

  const json = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new LlmOutputValidationError('LLM returned an empty response');
  }
  return extractJsonText(text);
}

/**
 * Calls the configured structured-JSON LLM provider (Groq when LLM_API_KEY starts with `gsk_`,
 * otherwise Gemini REST generateContent) and validates the returned payload against the Zod schema.
 */
export const invokeGeminiStructuredJson: StructuredLlmInvoker = async <T>(
  req: StructuredLlmRequest<T>,
): Promise<StructuredLlmResponse<T>> => {
  if (!req.apiKey) {
    throw new Error('LLM_API_KEY is not configured');
  }

  const rawText = await withBoundedRetry(() => requestStructuredCompletionText(req), {
    maxAttempts: 2,
    baseDelayMs: 200,
    shouldRetry: (err) => !(err instanceof LlmOutputValidationError),
  });

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new LlmOutputValidationError('LLM output is not valid JSON');
  }

  const validated = req.outputSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new LlmOutputValidationError(
      `LLM output failed schema validation: ${validated.error.issues[0]?.message ?? 'invalid schema'}`,
    );
  }

  return {
    data: validated.data,
    source: 'llm',
  };
};
