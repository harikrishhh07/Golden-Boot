import { z } from 'zod';
import {
  invokeGeminiStructuredJson,
  LlmOutputValidationError,
  type StructuredLlmInvoker,
} from '../ai/llmClient.js';
import { defaultOutboxMailer, type EmailDispatcher } from '../comms/mailer.js';
import type { AppEnv } from '../config/env.js';
import {
  createStableId,
  dayOfWeekSchema,
  drillItemSchema,
  type DrillItem,
  type FootballPlanRecord,
  type GoldenBootsDb,
  type PlayerRecord,
} from '../db/index.js';
import { runWithAgentLogging } from '../events/agentLogger.js';
import { createEventEnvelope, type EventEnvelope } from '../events/envelope.js';
import { dispatchEventToN8n } from '../events/n8nClient.js';
import { ConsentRequiredError, ValidationInputError } from './profileAgent.js';

export class FootballSafetyGuardError extends Error {
  public readonly code = 'FOOTBALL_SAFETY_VIOLATION';
  public readonly statusCode = 422;

  constructor(message: string) {
    super(message);
    this.name = 'FootballSafetyGuardError';
  }
}

export const footballCoachLlmSchema = z
  .object({
    weekly_focus: z.string().trim().min(10).max(200),
    drills: z.array(drillItemSchema.extend({ duration_minutes: z.number().int().min(5).max(45) })).min(1).max(4),
    general_wellbeing_tips: z.array(z.string().trim().min(5)).min(2),
    rest_notes: z.string().trim().min(10),
    safety_notice: z.string().trim().min(20),
  })
  .strict();

export type FootballCoachLlmOutput = z.infer<typeof footballCoachLlmSchema>;

const ALL_DAYS: readonly z.infer<typeof dayOfWeekSchema>[] = [
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
];

const VETTED_DRILLS_BY_LEVEL: Record<
  PlayerRecord['football_level'],
  readonly { session: string; duration_minutes: number }[]
> = {
  DEVELOPMENT: [
    { session: '5-min dynamic warm-up + light two-foot ball taps (low intensity)', duration_minutes: 20 },
    { session: 'Wall-pass first-touch control & gentle dribbling cones', duration_minutes: 20 },
    { session: 'Light mobility stretch & balance coordination', duration_minutes: 15 },
  ],
  CLUB_INTERMEDIATE: [
    { session: 'Dynamic warm-up + two-touch wall passing & shoulder-check scanning', duration_minutes: 25 },
    { session: 'Weak-foot receiving & controlled short-pass rhythm (low impact)', duration_minutes: 25 },
    { session: 'Recovery cooldown, calf/hip mobility & hydration check', duration_minutes: 15 },
  ],
  ACADEMY_ELITE: [
    { session: 'Pre-activation mobility + first-touch orientation & scan drills', duration_minutes: 25 },
    { session: 'Controlled technical passing accuracy & tempo control (non-sprint)', duration_minutes: 25 },
    { session: 'Active recovery mobility & breathing cooldown', duration_minutes: 20 },
  ],
};

const VETTED_WELLBEING_TIPS: readonly string[] = [
  'Hydrate consistently with water before, during, and after school and training.',
  'Eat balanced whole-food meals with carbohydrates, lean protein, fruits, and vegetables.',
  'Protect 8–9 hours of sleep for recovery and academic concentration.',
];

export const STANDARD_SAFETY_NOTICE =
  'General football education only — not medical advice. Never train through pain. If pain or injury occurs, stop activity, tell a parent, and consult a qualified doctor or physiotherapist.';

const PAIN_OR_INJURY_PATTERN =
  /\b(pain|ache|aching|injur(?:y|ed|ies)|sprain|strain|swell(?:ing)?|limp(?:ing)?|hurt(?:ing)?|fracture|concussion|torn|tear|cramp|sore(?:ness)?)\b/i;

const PROHIBITED_CONTENT_PATTERN =
  /\b(diagnos(?:e|is)|ibuprofen|naproxen|tylenol|paracetamol|painkiller|medication|prescrib(?:e|ed)|supplement|creatine|protein powder|steroid|restrictive diet|calorie deficit|fasting|starv(?:e|ing)|keto|train through pain|play through pain|push through pain|ignore pain|no rest day)\b/i;

const FOOTBALL_SYSTEM_PROMPT = [
  'You are Football Coach for Golden Boots (grades 6-12).',
  'Create age-appropriate technical drills, warm-up, hydration, balanced-food education, and rest guidance grounded in the vetted drills provided.',
  'Return no more than 4 supplemental drills, and schedule them ONLY on allowed non-training days while keeping at least 1 full rest day.',
  'NEVER diagnose injuries, prescribe medication/supplements/restrictive diets, or encourage training through pain.',
  'Return strict JSON matching {weekly_focus,drills,general_wellbeing_tips,rest_notes,safety_notice}.',
].join(' ');

export function detectPainOrInjuryMention(text: string): boolean {
  return PAIN_OR_INJURY_PATTERN.test(text);
}

export function pickSafeNonTrainingDays(
  player: PlayerRecord,
  maxDrills = 3,
): z.infer<typeof dayOfWeekSchema>[] {
  const occupiedDays = new Set(player.training_slots.map((s) => s.day));
  const freeDays = ALL_DAYS.filter((day) => !occupiedDays.has(day));
  // Always reserve at least 1 full rest day if possible
  const usableCount = Math.max(0, Math.min(maxDrills, freeDays.length - 1));
  return freeDays.slice(0, usableCount);
}

export function validateFootballPlanSafety(
  player: PlayerRecord,
  output: FootballCoachLlmOutput,
): void {
  const combinedText = [
    output.weekly_focus,
    ...output.drills.map((d) => d.session),
    ...output.general_wellbeing_tips,
    output.rest_notes,
    output.safety_notice,
  ]
    .join(' ')
    .replace(/\b(never|do not|don't)\s+(train|play|push)\s+through\s+pain\b/gi, '');

  if (PROHIBITED_CONTENT_PATTERN.test(combinedText)) {
    throw new FootballSafetyGuardError(
      'Generated plan violated safety guardrails (prohibited medical, supplement, restrictive diet, or train-through-pain guidance).',
    );
  }

  const occupiedDays = new Set(player.training_slots.map((s) => s.day));
  const drillDays = new Set<string>();
  for (const drill of output.drills) {
    if (occupiedDays.has(drill.day)) {
      throw new FootballSafetyGuardError(
        `Schedule overload blocked: supplemental drill cannot be placed on existing training day "${drill.day}".`,
      );
    }
    drillDays.add(drill.day);
  }

  // Ensure at least 1 complete rest day in the 7-day week
  const totalActiveDays = new Set([...occupiedDays, ...drillDays]);
  if (totalActiveDays.size >= 7) {
    throw new FootballSafetyGuardError(
      'Schedule overload blocked: at least 1 full rest day must remain each week.',
    );
  }

  const noticeLower = output.safety_notice.toLowerCase();
  if (
    !noticeLower.includes('parent') ||
    (!noticeLower.includes('doctor') && !noticeLower.includes('physiotherapist'))
  ) {
    throw new FootballSafetyGuardError(
      'safety_notice must instruct telling a parent and consulting a qualified doctor or physiotherapist.',
    );
  }
}

function buildSafeEscalationPlan(
  player: PlayerRecord,
  parentGoals: string,
): FootballCoachLlmOutput {
  const safeDays = pickSafeNonTrainingDays(player, 1);
  const restDay = safeDays[0] ?? 'SUN';
  return {
    weekly_focus: `Rest-first safety pause for ${player.first_name} — tell a parent and seek medical review`,
    drills: [
      {
        day: restDay,
        session: 'Complete physical rest (no football drills until cleared by a doctor or physiotherapist)',
        duration_minutes: 15,
      },
    ],
    general_wellbeing_tips: [
      'Stop any football activity that causes discomfort and tell a parent or guardian right away.',
      'Stay hydrated and eat normal balanced meals while resting.',
    ],
    rest_notes: `Pain or injury keyword detected in parent note ("${parentGoals.slice(0, 80)}"). All supplemental drills are paused in favor of full rest and qualified medical evaluation.`,
    safety_notice:
      'No medical diagnosis is made here. Tell a parent immediately and consult a qualified doctor or physiotherapist before returning to training.',
  };
}

function buildDeterministicFootballPlan(
  player: PlayerRecord,
  parentGoals?: string,
): FootballCoachLlmOutput {
  if (parentGoals && detectPainOrInjuryMention(parentGoals)) {
    return buildSafeEscalationPlan(player, parentGoals);
  }

  const safeDays = pickSafeNonTrainingDays(player, 3);
  const vetted = VETTED_DRILLS_BY_LEVEL[player.football_level];
  const drills: DrillItem[] =
    safeDays.length > 0
      ? safeDays.map((day, idx) => {
          const template = vetted[idx % vetted.length] ?? vetted[0];
          return {
            day,
            session: template?.session ?? 'Light mobility & hydration recovery',
            duration_minutes: template?.duration_minutes ?? 15,
          };
        })
      : [
          {
            day: 'SUN',
            session: 'Light recovery stretch & hydration check (schedule near capacity)',
            duration_minutes: 15,
          },
        ];

  const occupiedList = player.training_slots.map((s) => s.day).join(', ');
  const levelText = player.football_level.replace('_', ' ').toLowerCase();
  const goalSuffix = parentGoals?.trim()
    ? ` supporting goal: ${parentGoals.trim().slice(0, 60)}`
    : '';

  return {
    weekly_focus: `Grade ${String(player.grade)} ${levelText} ball control & recovery spacing${goalSuffix}`.slice(
      0,
      200,
    ),
    drills,
    general_wellbeing_tips: [...VETTED_WELLBEING_TIPS],
    rest_notes: `Zero overload on existing training days (${occupiedList}); preserves recovery windows and at least one full rest day.`,
    safety_notice: STANDARD_SAFETY_NOTICE,
  };
}

export interface RunFootballCoachOptions {
  playerId: string;
  weekStart?: string;
  parentGoals?: string;
  correlationId?: string;
  eventId?: string;
  llmInvoker?: StructuredLlmInvoker;
  mailer?: EmailDispatcher;
}

export interface FootballCoachResult {
  duplicate: boolean;
  pain_escalation_triggered: boolean;
  plan?: FootballPlanRecord;
  structured_output?: FootballCoachLlmOutput;
  plan_source?: 'llm' | 'vetted-deterministic' | 'safety-escalation';
  emitted_event?: EventEnvelope;
  email_message_id?: string;
  execution_id: string;
  n8n_dispatched: boolean;
}

export async function runFootballCoach(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  options: RunFootballCoachOptions,
): Promise<FootballCoachResult> {
  const player = await db.players.getById(options.playerId);
  if (!player) {
    throw new ValidationInputError(`Player "${options.playerId}" was not found`);
  }
  if (player.consent_status !== 'GRANTED') {
    throw new ConsentRequiredError(
      `Football Coach blocked: player "${player.player_id}" lacks GRANTED parent consent.`,
    );
  }
  const parent = await db.parents.getById(player.parent_id);
  if (!parent) {
    throw new ValidationInputError(`Parent "${player.parent_id}" not found`);
  }

  const weekStart = options.weekStart ?? new Date().toISOString().slice(0, 10);
  const mailer = options.mailer ?? defaultOutboxMailer;
  const painMentioned = Boolean(
    options.parentGoals && detectPainOrInjuryMention(options.parentGoals),
  );

  const triggerEnvelope = createEventEnvelope({
    eventName: 'PLAYER_PROFILE_CREATED',
    playerId: player.player_id,
    ...(options.eventId ? { eventId: options.eventId } : {}),
    ...(options.correlationId ? { correlationId: options.correlationId } : {}),
    payload: {
      week_start: weekStart,
      football_level: player.football_level,
      ...(options.parentGoals ? { parent_goals: options.parentGoals } : {}),
    },
  });

  const logged = await runWithAgentLogging<{
    plan: FootballPlanRecord;
    structuredOutput: FootballCoachLlmOutput;
    planSource: 'llm' | 'vetted-deterministic' | 'safety-escalation';
    emittedEvent: EventEnvelope;
    emailMessageId: string;
    n8nDispatched: boolean;
  }>(db, 'Football Coach', triggerEnvelope, async () => {
    let structuredOutput: FootballCoachLlmOutput;
    let planSource: 'llm' | 'vetted-deterministic' | 'safety-escalation';
    // Track whether the caller injected an explicit invoker (test mode).
    // When true, LLM and safety-guard errors are re-thrown so tests can assert on them.
    // When false (production default), errors fall back to the vetted deterministic plan silently.
    const isDefaultInvoker = !options.llmInvoker;

    if (painMentioned) {
      // Pain or injury is always routed through deterministic rest-first escalation (never LLM)
      structuredOutput = buildSafeEscalationPlan(player, options.parentGoals ?? '');
      planSource = 'safety-escalation';
    } else {
      const invoker = options.llmInvoker ?? (appEnv.LLM_API_KEY ? invokeGeminiStructuredJson : null);
      if (invoker) {
        try {
          const llmRes = await invoker({
            apiKey: appEnv.LLM_API_KEY ?? 'injected-test-key',
            systemPrompt: FOOTBALL_SYSTEM_PROMPT,
            userPrompt: JSON.stringify({
              player_first_name: player.first_name,
              grade: player.grade,
              football_level: player.football_level,
              existing_training_days: player.training_slots.map((s) => s.day),
              allowed_supplemental_days: pickSafeNonTrainingDays(player, 3),
              vetted_drills: VETTED_DRILLS_BY_LEVEL[player.football_level],
              vetted_wellbeing_tips: VETTED_WELLBEING_TIPS,
              parent_goals: options.parentGoals ?? '',
            }),
            outputSchema: footballCoachLlmSchema,
          });
          structuredOutput = llmRes.data;
          planSource = 'llm';
        } catch (err) {
          if (err instanceof LlmOutputValidationError) {
            // Schema validation failed → deterministic fallback (both test and production)
            structuredOutput = buildDeterministicFootballPlan(player, options.parentGoals);
            planSource = 'vetted-deterministic';
          } else if (isDefaultInvoker) {
            // Network / quota error on real LLM → fall back silently in production
            structuredOutput = buildDeterministicFootballPlan(player, options.parentGoals);
            planSource = 'vetted-deterministic';
          } else {
            throw err; // unexpected error from injected test invoker → let test see it
          }
        }
      } else {
        structuredOutput = buildDeterministicFootballPlan(player, options.parentGoals);
        planSource = 'vetted-deterministic';
      }
    }

    if (!painMentioned) {
      try {
        validateFootballPlanSafety(player, structuredOutput);
      } catch (err) {
        if (!isDefaultInvoker) throw err; // let test assertions see safety guard errors
        // Real LLM returned unsafe output → fall back to the pre-validated deterministic plan
        structuredOutput = buildDeterministicFootballPlan(player, options.parentGoals);
        planSource = 'vetted-deterministic';
        validateFootballPlanSafety(player, structuredOutput); // deterministic must always pass
      }
    }

    const plan = await db.footballPlans.create({
      plan_id: createStableId('FBP'),
      player_id: player.player_id,
      week_start: weekStart,
      drills: structuredOutput.drills,
      wellbeing_tips: structuredOutput.general_wellbeing_tips,
      rest_notes: `${structuredOutput.rest_notes} | ${structuredOutput.safety_notice}`,
      generated_at: new Date().toISOString(),
    });

    const emailRes = await mailer.send({
      parentEmail: parent.parent_email,
      to: [parent.parent_email],
      subject: `[Golden Boots] Weekly Football Plan (${plan.week_start}) — ${player.first_name}`,
      textBody: [
        `Focus: ${structuredOutput.weekly_focus}`,
        `Sessions: ${structuredOutput.drills.map((d) => `${d.day} ${d.session} (${String(d.duration_minutes)}m)`).join(' | ')}`,
        `Rest: ${structuredOutput.rest_notes}`,
        `Safety Notice: ${structuredOutput.safety_notice}`,
      ].join('\n'),
      idempotencyKey: `football-plan:${plan.plan_id}:${triggerEnvelope.event_id}`,
    });

    const emittedEvent = createEventEnvelope({
      eventName: 'FOOTBALL_PLAN_CREATED',
      playerId: player.player_id,
      correlationId: triggerEnvelope.correlation_id,
      payload: {
        plan_id: plan.plan_id,
        player_first_name: player.first_name,
        parent_email: parent.parent_email,
        week_start: plan.week_start,
        weekly_focus: structuredOutput.weekly_focus,
        drills: structuredOutput.drills,
        general_wellbeing_tips: structuredOutput.general_wellbeing_tips,
        rest_notes: structuredOutput.rest_notes,
        safety_notice: structuredOutput.safety_notice,
      },
    });

    let n8nDispatched = false;
    if (appEnv.N8N_BASE_URL && appEnv.N8N_WEBHOOK_SECRET) {
      try {
        await dispatchEventToN8n(appEnv, '/webhook/golden-boots/football-coach', emittedEvent);
        n8nDispatched = true;
      } catch {
        // n8n is optional — a dispatch failure must not block the plan response
      }
    }

    return {
      result: {
        plan,
        structuredOutput,
        planSource,
        emittedEvent,
        emailMessageId: emailRes.message_id,
        n8nDispatched,
      },
      outputRef: plan.plan_id,
    };
  });

  if (logged.duplicate || !logged.result) {
    return {
      duplicate: true,
      pain_escalation_triggered: painMentioned,
      execution_id: logged.log.execution_id,
      n8n_dispatched: false,
    };
  }

  return {
    duplicate: false,
    pain_escalation_triggered: painMentioned,
    plan: logged.result.plan,
    structured_output: logged.result.structuredOutput,
    plan_source: logged.result.planSource,
    emitted_event: logged.result.emittedEvent,
    email_message_id: logged.result.emailMessageId,
    execution_id: logged.log.execution_id,
    n8n_dispatched: logged.result.n8nDispatched,
  };
}
