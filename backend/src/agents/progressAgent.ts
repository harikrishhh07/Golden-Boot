import { z } from 'zod';
import {
  invokeGeminiStructuredJson,
  type StructuredLlmInvoker,
} from '../ai/llmClient.js';
import { defaultOutboxMailer, type EmailDispatcher } from '../comms/mailer.js';
import type { AppEnv } from '../config/env.js';
import {
  createStableId,
  homeworkStatusSchema,
  type BookingRecord,
  type FeedbackRecord,
  type GoldenBootsDb,
  type ProgressReportRecord,
} from '../db/index.js';
import { runWithAgentLogging } from '../events/agentLogger.js';
import { createEventEnvelope, type EventEnvelope } from '../events/envelope.js';
import { dispatchEventToN8n } from '../events/n8nClient.js';
import { ApprovalAuthError } from './approvalGate.js';
import { ValidationInputError } from './profileAgent.js';

export const feedbackSubmissionInputSchema = z
  .object({
    booking_id: z.string().trim().min(3),
    parent_id: z.string().trim().min(3).optional(),
    attended: z.boolean(),
    understanding_rating: z.number().int().min(1).max(5),
    tutor_rating: z.number().int().min(1).max(5),
    homework_status: homeworkStatusSchema,
    parent_comment: z.string().trim().max(1000).default(''),
  })
  .strict();

export type FeedbackSubmissionInput = z.infer<typeof feedbackSubmissionInputSchema>;

export const progressReportLlmSchema = z
  .object({
    observed_progress: z
      .object({
        measured_facts: z.array(z.string().trim().min(3)).min(1),
        subjective_notes: z.array(z.string().trim()),
      })
      .strict(),
    strengths: z.array(z.string().trim().min(3)).min(1),
    improvement_areas: z.array(z.string().trim().min(3)).min(1),
    next_steps: z.array(z.string().trim().min(3)).min(1),
  })
  .strict();

export type ProgressReportLlmOutput = z.infer<typeof progressReportLlmSchema>;

const PROGRESS_SYSTEM_PROMPT = [
  'You are Progress Agent for Golden Boots.',
  'Separate measured_facts (attendance, 1-5 ratings, homework_status from records) from subjective_notes (parent comments).',
  'Never fabricate school grades, test scores, percentages, or unsupported trends.',
  'Return strict JSON matching {observed_progress:{measured_facts,subjective_notes},strengths,improvement_areas,next_steps}.',
].join(' ');

function buildMeasuredFacts(
  records: readonly FeedbackRecord[],
  latest: FeedbackRecord,
): {
  measuredFacts: string[];
  subjectiveNotes: string[];
  evidenceWindow: string;
} {
  const sorted = [...records].sort((a, b) => a.submitted_at.localeCompare(b.submitted_at));
  const earliestDate = (sorted[0]?.submitted_at ?? latest.submitted_at).slice(0, 10);
  const latestDate = (sorted[sorted.length - 1]?.submitted_at ?? latest.submitted_at).slice(0, 10);
  const attendedCount = sorted.filter((f) => f.attended).length;

  const measuredFacts: string[] = [
    `Sessions with verified feedback in window: ${String(sorted.length)} (attended: ${String(attendedCount)}/${String(sorted.length)})`,
    `Latest session (${latest.booking_id}): attended=${latest.attended ? 'Yes' : 'No'}, understanding=${String(latest.understanding_rating)}/5, tutor_rating=${String(latest.tutor_rating)}/5`,
    `Homework status recorded: ${latest.homework_status}`,
  ];

  const subjectiveNotes = sorted
    .filter((f) => f.parent_comment.trim().length > 0)
    .map((f) => `Parent note (${f.submitted_at.slice(0, 10)}): ${f.parent_comment.trim()}`);

  return {
    measuredFacts,
    subjectiveNotes,
    evidenceWindow: `${earliestDate} to ${latestDate}`,
  };
}

function buildDeterministicProgressReport(
  measuredFacts: string[],
  subjectiveNotes: string[],
  latest: FeedbackRecord,
  hasPriorHistory: boolean,
): ProgressReportLlmOutput {
  const strengths: string[] = [];
  const improvementAreas: string[] = [];
  const nextSteps: string[] = [];

  if (latest.attended) {
    strengths.push('Confirmed session attendance recorded.');
  } else {
    improvementAreas.push('Session marked as not attended; confirm scheduling fit.');
  }

  if (latest.understanding_rating >= 4) {
    strengths.push(
      `Measured understanding rating of ${String(latest.understanding_rating)}/5 in latest session.`,
    );
  } else {
    improvementAreas.push(
      `Understanding rating recorded at ${String(latest.understanding_rating)}/5; reinforce core concepts.`,
    );
  }

  if (latest.homework_status === 'COMPLETED') {
    strengths.push('Assigned homework recorded as COMPLETED.');
  } else {
    improvementAreas.push(`Homework status recorded as ${latest.homework_status}.`);
  }

  if (improvementAreas.length === 0) {
    improvementAreas.push('Continue monitoring understanding consistency across upcoming sessions.');
  }

  nextSteps.push(
    hasPriorHistory
      ? 'Compare next session ratings against this evidence window without overloading training days.'
      : 'Collect a second session feedback record to establish multi-session trend evidence.',
  );
  nextSteps.push('Keep parent copied on tutor follow-up practice notes.');

  return {
    observed_progress: {
      measured_facts: measuredFacts,
      subjective_notes: subjectiveNotes,
    },
    strengths,
    improvement_areas: improvementAreas,
    next_steps: nextSteps,
  };
}

export async function submitBookingFeedback(
  db: GoldenBootsDb,
  rawInput: unknown,
): Promise<{ feedback: FeedbackRecord; booking: BookingRecord }> {
  const input = feedbackSubmissionInputSchema.parse(rawInput);

  const booking = await db.bookings.getById(input.booking_id);
  if (!booking) {
    throw new ValidationInputError(`Booking "${input.booking_id}" was not found`);
  }

  if (
    booking.booking_status === 'PENDING_PARENT_APPROVAL' ||
    booking.booking_status === 'CANCELLED'
  ) {
    throw new ValidationInputError(
      `Cannot submit feedback for booking "${booking.booking_id}" with status "${booking.booking_status}"`,
    );
  }

  const player = await db.players.getById(booking.player_id);
  if (!player) {
    throw new ValidationInputError(`Player "${booking.player_id}" not found`);
  }

  if (input.parent_id && input.parent_id !== player.parent_id) {
    throw new ApprovalAuthError(
      'Only the owning parent may submit feedback for this booking',
      403,
    );
  }

  const feedback = await db.feedback.create({
    feedback_id: createStableId('FBK'),
    booking_id: booking.booking_id,
    attended: input.attended,
    understanding_rating: input.understanding_rating,
    tutor_rating: input.tutor_rating,
    homework_status: input.homework_status,
    parent_comment: input.parent_comment,
    submitted_at: new Date().toISOString(),
  });

  const updatedBooking =
    booking.booking_status === 'COMPLETED'
      ? booking
      : await db.bookings.update(booking.booking_id, {
          ...booking,
          booking_status: 'COMPLETED',
        });

  return { feedback, booking: updatedBooking };
}

export interface RunProgressAgentOptions {
  feedbackId: string;
  correlationId?: string;
  eventId?: string;
  llmInvoker?: StructuredLlmInvoker;
  mailer?: EmailDispatcher;
}

export interface ProgressAgentResult {
  duplicate: boolean;
  report?: ProgressReportRecord;
  structured_output?: ProgressReportLlmOutput;
  report_source?: 'llm' | 'deterministic-template';
  emitted_event?: EventEnvelope;
  email_message_id?: string;
  execution_id: string;
  n8n_dispatched: boolean;
}

export async function runProgressAgent(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  options: RunProgressAgentOptions,
): Promise<ProgressAgentResult> {
  const feedback = await db.feedback.getById(options.feedbackId);
  if (!feedback) {
    throw new ValidationInputError(`Feedback "${options.feedbackId}" was not found`);
  }

  const booking = await db.bookings.getById(feedback.booking_id);
  if (!booking) {
    throw new ValidationInputError(`Booking "${feedback.booking_id}" was not found`);
  }

  const [player, tutor] = await Promise.all([
    db.players.getById(booking.player_id),
    db.tutors.getById(booking.tutor_id),
  ]);
  if (!player) {
    throw new ValidationInputError(`Player "${booking.player_id}" not found`);
  }

  const parent = await db.parents.getById(player.parent_id);
  if (!parent) {
    throw new ValidationInputError(`Parent "${player.parent_id}" not found`);
  }

  const mailer = options.mailer ?? defaultOutboxMailer;

  const triggerEnvelope = createEventEnvelope({
    eventName: 'CLASS_FEEDBACK_SUBMITTED',
    playerId: player.player_id,
    eventId: options.eventId ?? `EVT-PRG-${feedback.feedback_id}`,
    ...(options.correlationId ? { correlationId: options.correlationId } : {}),
    payload: {
      feedback_id: feedback.feedback_id,
      booking_id: booking.booking_id,
    },
  });

  const logged = await runWithAgentLogging<{
    report: ProgressReportRecord;
    structuredOutput: ProgressReportLlmOutput;
    reportSource: 'llm' | 'deterministic-template';
    emittedEvent: EventEnvelope;
    emailMessageId: string;
    n8nDispatched: boolean;
  }>(db, 'Progress Agent', triggerEnvelope, async () => {
    const [playerBookings, allFeedback, priorReports] = await Promise.all([
      db.bookings.listByPlayerId(player.player_id),
      db.feedback.list(),
      db.progressReports.listByPlayerId(player.player_id),
    ]);

    const playerBookingIds = new Set(playerBookings.map((b) => b.booking_id));
    const playerFeedback = allFeedback.filter((f) => playerBookingIds.has(f.booking_id));
    const { measuredFacts, subjectiveNotes, evidenceWindow } = buildMeasuredFacts(
      playerFeedback.length > 0 ? playerFeedback : [feedback],
      feedback,
    );

    let structuredOutput: ProgressReportLlmOutput;
    let reportSource: 'llm' | 'deterministic-template';
    const invoker = options.llmInvoker ?? (appEnv.LLM_API_KEY ? invokeGeminiStructuredJson : null);

    if (invoker) {
      const llmRes = await invoker({
        apiKey: appEnv.LLM_API_KEY ?? 'injected-test-key',
        systemPrompt: PROGRESS_SYSTEM_PROMPT,
        userPrompt: JSON.stringify({
          player_first_name: player.first_name,
          grade: player.grade,
          evidence_window: evidenceWindow,
          measured_facts: measuredFacts,
          subjective_notes: subjectiveNotes,
          prior_reports_count: priorReports.length,
        }),
        outputSchema: progressReportLlmSchema,
      });
      structuredOutput = llmRes.data;
      reportSource = 'llm';
    } else {
      structuredOutput = buildDeterministicProgressReport(
        measuredFacts,
        subjectiveNotes,
        feedback,
        priorReports.length > 0,
      );
      reportSource = 'deterministic-template';
    }

    const report = await db.progressReports.create({
      report_id: createStableId('RPT'),
      player_id: player.player_id,
      evidence_window: evidenceWindow,
      strengths: structuredOutput.strengths,
      improvement_areas: structuredOutput.improvement_areas,
      next_steps: structuredOutput.next_steps,
      generated_at: new Date().toISOString(),
    });

    const emailRes = await mailer.send({
      parentEmail: parent.parent_email,
      to: [parent.parent_email],
      ...(tutor?.tutor_email ? { cc: [tutor.tutor_email] } : {}),
      subject: `[Golden Boots] Progress Report ${report.report_id} — ${player.first_name}`,
      textBody: [
        `Progress Report (${report.evidence_window})`,
        `Measured Facts: ${structuredOutput.observed_progress.measured_facts.join(' | ')}`,
        `Subjective Parent Notes: ${structuredOutput.observed_progress.subjective_notes.join(' | ') || 'None'}`,
        `Strengths: ${report.strengths.join(' | ')}`,
        `Improvement Areas: ${report.improvement_areas.join(' | ')}`,
        `Next Steps: ${report.next_steps.join(' | ')}`,
      ].join('\n'),
      idempotencyKey: `progress-report:${report.report_id}:${triggerEnvelope.event_id}`,
    });

    const emittedEvent = createEventEnvelope({
      eventName: 'PROGRESS_REPORT_CREATED',
      playerId: player.player_id,
      correlationId: triggerEnvelope.correlation_id,
      payload: {
        report_id: report.report_id,
        evidence_window: report.evidence_window,
        observed_progress: structuredOutput.observed_progress,
        strengths: report.strengths,
        improvement_areas: report.improvement_areas,
        next_steps: report.next_steps,
      },
    });

    let n8nDispatched = false;
    if (appEnv.N8N_BASE_URL && appEnv.N8N_WEBHOOK_SECRET) {
      try {
        await dispatchEventToN8n(appEnv, '/webhook/golden-boots/progress-agent', emittedEvent);
        n8nDispatched = true;
      } catch {
        // n8n is optional — dispatch failure must not block the progress agent response
      }
    }

    return {
      result: {
        report,
        structuredOutput,
        reportSource,
        emittedEvent,
        emailMessageId: emailRes.message_id,
        n8nDispatched,
      },
      outputRef: report.report_id,
    };
  });

  if (logged.duplicate || !logged.result) {
    return {
      duplicate: true,
      execution_id: logged.log.execution_id,
      n8n_dispatched: false,
    };
  }

  return {
    duplicate: false,
    report: logged.result.report,
    structured_output: logged.result.structuredOutput,
    report_source: logged.result.reportSource,
    emitted_event: logged.result.emittedEvent,
    email_message_id: logged.result.emailMessageId,
    execution_id: logged.log.execution_id,
    n8n_dispatched: logged.result.n8nDispatched,
  };
}
