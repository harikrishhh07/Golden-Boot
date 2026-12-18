import { z } from 'zod';
import {
  invokeGeminiStructuredJson,
  type StructuredLlmInvoker,
} from '../ai/llmClient.js';
import type { AppEnv } from '../config/env.js';
import {
  createStableId,
  dayOfWeekSchema,
  footballLevelSchema,
  timeSlotSchema,
  type GoldenBootsDb,
  type ParentRecord,
  type PlayerRecord,
  type TimeSlot,
} from '../db/index.js';
import { runWithAgentLogging } from '../events/agentLogger.js';
import { createEventEnvelope, type EventEnvelope } from '../events/envelope.js';
import { dispatchEventToN8n } from '../events/n8nClient.js';

export class ConsentRequiredError extends Error {
  public readonly code = 'CONSENT_REQUIRED';
  public readonly statusCode = 403;

  constructor(message = 'Verified parent consent is required before processing a player profile') {
    super(message);
    this.name = 'ConsentRequiredError';
  }
}

export class ValidationInputError extends Error {
  public readonly code = 'VALIDATION_ERROR';
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'ValidationInputError';
  }
}

const DAY_ALIASES: Record<string, z.infer<typeof dayOfWeekSchema>> = {
  mon: 'MON',
  monday: 'MON',
  tue: 'TUE',
  tues: 'TUE',
  tuesday: 'TUE',
  wed: 'WED',
  wednesday: 'WED',
  thu: 'THU',
  thur: 'THU',
  thurs: 'THU',
  thursday: 'THU',
  fri: 'FRI',
  friday: 'FRI',
  sat: 'SAT',
  saturday: 'SAT',
  sun: 'SUN',
  sunday: 'SUN',
};

const LEVEL_ALIASES: Record<string, z.infer<typeof footballLevelSchema>> = {
  development: 'DEVELOPMENT',
  club_intermediate: 'CLUB_INTERMEDIATE',
  'club intermediate': 'CLUB_INTERMEDIATE',
  academy_elite: 'ACADEMY_ELITE',
  'academy elite': 'ACADEMY_ELITE',
};

export function normalizeFootballLevel(
  raw: string,
): z.infer<typeof footballLevelSchema> {
  const key = raw.trim().toLowerCase();
  const mapped = LEVEL_ALIASES[key];
  if (!mapped) {
    throw new ValidationInputError(
      `Unsupported football_level "${raw}". Expected Development, Club Intermediate, or Academy Elite.`,
    );
  }
  return mapped;
}

export function normalizeSubjectList(raw: string | readonly string[]): string[] {
  const parts = typeof raw === 'string' ? raw.split(',') : raw;
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const part of parts) {
    const trimmed = part.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      normalized.push(trimmed);
    }
  }
  return normalized;
}

export function normalizeTrainingSlots(
  raw: string | readonly TimeSlot[],
  defaultTimezone = 'UTC',
): TimeSlot[] {
  if (typeof raw !== 'string') {
    const validated = z.array(timeSlotSchema).min(1).parse(raw);
    for (const slot of validated) {
      if (slot.start_time >= slot.end_time) {
        throw new ValidationInputError(
          `Training slot ${slot.day} ${slot.start_time}-${slot.end_time} has end_time before start_time`,
        );
      }
    }
    return validated;
  }

  const segments = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    throw new ValidationInputError('At least one football training slot is required');
  }

  return segments.map((segment) => {
    const match = /^([A-Za-z]+)\s+(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})(?:\s+([A-Za-z/_+-]+))?$/.exec(
      segment,
    );
    if (!match) {
      throw new ValidationInputError(
        `Invalid training slot format "${segment}". Expected e.g. "Tue 17:30-19:00"`,
      );
    }

    const dayToken = match[1]?.toLowerCase() ?? '';
    const day = DAY_ALIASES[dayToken];
    if (!day) {
      throw new ValidationInputError(`Unrecognized weekday "${match[1] ?? ''}" in training slot`);
    }

    const padTime = (t: string): string => {
      const [h = '00', m = '00'] = t.split(':');
      return `${h.padStart(2, '0')}:${m}`;
    };

    const startTime = padTime(match[2] ?? '');
    const endTime = padTime(match[3] ?? '');
    const timezone = match[4] ?? defaultTimezone;

    if (startTime >= endTime) {
      throw new ValidationInputError(
        `Training slot "${segment}" must end after it starts`,
      );
    }

    return timeSlotSchema.parse({
      day,
      start_time: startTime,
      end_time: endTime,
      timezone,
    });
  });
}

export const parentRegistrationInputSchema = z
  .object({
    parent_name: z.string().trim().min(2).max(100),
    parent_email: z.string().trim().email(),
    first_name: z.string().trim().min(1).max(60),
    grade: z.coerce.number().int().min(6).max(12),
    football_level: z.string().trim().min(1),
    training_slots: z.union([z.string().trim().min(1), z.array(timeSlotSchema).min(1)]),
    weak_subjects: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]),
    strong_subjects: z
      .union([z.string().trim(), z.array(z.string().trim())])
      .optional()
      .default([]),
    timezone: z.string().trim().min(1).default('UTC'),
    consent_accepted: z.boolean(),
    consent_version: z.string().trim().min(1).default('v1.0'),
  })
  .strict();

export type ParentRegistrationInput = z.infer<typeof parentRegistrationInputSchema>;

export const profileSummaryOutputSchema = z
  .object({
    profile_summary: z.string().trim().min(10).max(280),
  })
  .strict();

export interface ProfileAgentOutput {
  player_id: string;
  grade: number;
  football_level: PlayerRecord['football_level'];
  training_slots: TimeSlot[];
  weak_subjects: string[];
  strong_subjects: string[];
  profile_summary: string;
  summary_source: 'llm' | 'deterministic-template';
  correlation_id: string;
}

const PROFILE_SYSTEM_PROMPT = [
  'You are Profile Agent for Golden Boots (grades 6-12 student-athletes).',
  'Write one concise 1-2 sentence profile_summary (max 280 chars) using ONLY the provided fields.',
  'Never invent missing facts, school names, injuries, or grades. Never book tutors or contact the child.',
  'Return strict JSON: {"profile_summary": "..."}.',
].join(' ');

function buildDeterministicProfileSummary(player: PlayerRecord): string {
  const levelLabel = player.football_level.replace('_', ' ').toLowerCase();
  const slotLabels = player.training_slots.map((s) => `${s.day} ${s.start_time}-${s.end_time}`).join(', ');
  const focus = player.weak_subjects.join(', ');
  const strengths =
    player.strong_subjects.length > 0 ? ` Strengths: ${player.strong_subjects.join(', ')}.` : '';

  return `${player.first_name} (Grade ${String(player.grade)}, ${levelLabel}) trains ${slotLabels} and needs tutoring support in ${focus}.${strengths}`.slice(
    0,
    280,
  );
}

export async function registerParentAndPlayer(
  db: GoldenBootsDb,
  rawInput: unknown,
): Promise<{ parent: ParentRecord; player: PlayerRecord }> {
  const input = parentRegistrationInputSchema.parse(rawInput);

  if (!input.consent_accepted) {
    throw new ConsentRequiredError(
      'Parent consent checkbox must be accepted before creating a player record.',
    );
  }

  const footballLevel = normalizeFootballLevel(input.football_level);
  const trainingSlots = normalizeTrainingSlots(input.training_slots, input.timezone);
  const weakSubjects = normalizeSubjectList(input.weak_subjects);
  const strongSubjects = normalizeSubjectList(input.strong_subjects);

  if (weakSubjects.length === 0) {
    throw new ValidationInputError('At least one academic subject needing support is required.');
  }

  let parent = await db.parents.findByEmail(input.parent_email);
  if (!parent) {
    parent = await db.parents.create({
      parent_id: createStableId('PAR'),
      parent_name: input.parent_name,
      parent_email: input.parent_email,
      consent_timestamp: new Date().toISOString(),
      consent_version: input.consent_version,
      account_status: 'ACTIVE',
    });
  }

  const player = await db.players.create({
    player_id: createStableId('PLR'),
    first_name: input.first_name,
    grade: input.grade,
    football_level: footballLevel,
    training_slots: trainingSlots,
    weak_subjects: weakSubjects,
    strong_subjects: strongSubjects,
    parent_id: parent.parent_id,
    consent_status: 'GRANTED',
    profile_status: 'DRAFT',
  });

  return { parent, player };
}

export interface RunProfileAgentOptions {
  playerId: string;
  correlationId?: string;
  eventId?: string;
  llmInvoker?: StructuredLlmInvoker;
}

export interface RunProfileAgentResult {
  duplicate: boolean;
  player: PlayerRecord;
  output?: ProfileAgentOutput;
  emittedEvent?: EventEnvelope;
  n8nDispatched: boolean;
  executionId: string;
}

export async function runProfileAgent(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  options: RunProfileAgentOptions,
): Promise<RunProfileAgentResult> {
  const player = await db.players.getById(options.playerId);
  if (!player) {
    throw new ValidationInputError(`Player "${options.playerId}" was not found`);
  }

  if (player.consent_status !== 'GRANTED') {
    throw new ConsentRequiredError(
      `Profile Agent blocked: player "${player.player_id}" does not have GRANTED parent consent.`,
    );
  }

  const triggerEnvelope = createEventEnvelope({
    eventName: 'PLAYER_PROFILE_CREATED',
    playerId: player.player_id,
    ...(options.correlationId ? { correlationId: options.correlationId } : {}),
    ...(options.eventId ? { eventId: options.eventId } : {}),
    payload: {
      trigger: 'parent_registration_validated',
      grade: player.grade,
      football_level: player.football_level,
    },
  });

  const logged = await runWithAgentLogging<{
    updatedPlayer: PlayerRecord;
    output: ProfileAgentOutput;
    emittedEvent: EventEnvelope;
    n8nDispatched: boolean;
  }>(db, 'Profile Agent', triggerEnvelope, async () => {
    let profileSummary: string;
    let summarySource: 'llm' | 'deterministic-template';

    const invoker = options.llmInvoker ?? (appEnv.LLM_API_KEY ? invokeGeminiStructuredJson : null);
    if (invoker) {
      const llmRes = await invoker({
        apiKey: appEnv.LLM_API_KEY ?? 'injected-test-key',
        systemPrompt: PROFILE_SYSTEM_PROMPT,
        userPrompt: JSON.stringify({
          first_name: player.first_name,
          grade: player.grade,
          football_level: player.football_level,
          training_slots: player.training_slots,
          weak_subjects: player.weak_subjects,
          strong_subjects: player.strong_subjects,
        }),
        outputSchema: profileSummaryOutputSchema,
      });
      profileSummary = llmRes.data.profile_summary;
      summarySource = 'llm';
    } else {
      profileSummary = buildDeterministicProfileSummary(player);
      summarySource = 'deterministic-template';
    }

    const updatedPlayer = await db.players.update(player.player_id, {
      ...player,
      profile_status: 'ACTIVE',
    });

    const output: ProfileAgentOutput = {
      player_id: updatedPlayer.player_id,
      grade: updatedPlayer.grade,
      football_level: updatedPlayer.football_level,
      training_slots: updatedPlayer.training_slots,
      weak_subjects: updatedPlayer.weak_subjects,
      strong_subjects: updatedPlayer.strong_subjects,
      profile_summary: profileSummary,
      summary_source: summarySource,
      correlation_id: triggerEnvelope.correlation_id,
    };

    const emittedEvent = createEventEnvelope({
      eventName: 'PLAYER_PROFILE_CREATED',
      playerId: updatedPlayer.player_id,
      correlationId: triggerEnvelope.correlation_id,
      payload: output as unknown as Record<string, unknown>,
    });

    let n8nDispatched = false;
    if (appEnv.N8N_BASE_URL && appEnv.N8N_WEBHOOK_SECRET) {
      try {
        await dispatchEventToN8n(appEnv, '/webhook/golden-boots/profile-agent', emittedEvent);
        n8nDispatched = true;
      } catch {
        // n8n is optional — dispatch failure must not block the profile agent response
      }
    }

    return {
      result: { updatedPlayer, output, emittedEvent, n8nDispatched },
      outputRef: updatedPlayer.player_id,
    };
  });

  if (logged.duplicate || !logged.result) {
    return {
      duplicate: true,
      player,
      n8nDispatched: false,
      executionId: logged.log.execution_id,
    };
  }

  return {
    duplicate: false,
    player: logged.result.updatedPlayer,
    output: logged.result.output,
    emittedEvent: logged.result.emittedEvent,
    n8nDispatched: logged.result.n8nDispatched,
    executionId: logged.log.execution_id,
  };
}
