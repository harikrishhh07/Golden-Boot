import { z } from 'zod';
import {
  invokeGeminiStructuredJson,
  type StructuredLlmInvoker,
} from '../ai/llmClient.js';
import type { AppEnv } from '../config/env.js';
import {
  createStableId,
  type BookingRecord,
  type GoldenBootsDb,
  type MatchOfferRecord,
  type PlayerRecord,
  type TimeSlot,
  type TutorAvailabilityRecord,
  type TutorRecord,
} from '../db/index.js';
import { runWithAgentLogging } from '../events/agentLogger.js';
import { createEventEnvelope, type EventEnvelope } from '../events/envelope.js';
import { dispatchEventToN8n } from '../events/n8nClient.js';
import { ConsentRequiredError, ValidationInputError } from './profileAgent.js';

export interface TutorMatchScoringConfig {
  primarySubjectWeight: number;
  secondarySubjectWeight: number;
  gradeCenterWeight: number;
  gradeEdgeWeight: number;
  nonTrainingDayWeight: number;
  sameDayNoConflictWeight: number;
  multiSlotBonusWeight: number;
}

export const DEFAULT_MATCH_SCORING: TutorMatchScoringConfig = {
  primarySubjectWeight: 45,
  secondarySubjectWeight: 35,
  gradeCenterWeight: 25,
  gradeEdgeWeight: 20,
  nonTrainingDayWeight: 20,
  sameDayNoConflictWeight: 10,
  multiSlotBonusWeight: 10,
};

export const matchReasonOutputSchema = z
  .object({
    match_reason: z.string().trim().min(10).max(260),
  })
  .strict();

const DAY_INDEX: Record<TutorAvailabilityRecord['day_of_week'], number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr = '0', mStr = '0'] = hhmm.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function formatMinutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function timeRangesOverlap(
  aStartMin: number,
  aEndMin: number,
  bStartMin: number,
  bEndMin: number,
): boolean {
  return aStartMin < bEndMin && bStartMin < aEndMin;
}

export function isoTimestampsOverlap(
  aStartIso: string,
  aEndIso: string,
  bStartIso: string,
  bEndIso: string,
): boolean {
  const aStart = Date.parse(aStartIso);
  const aEnd = Date.parse(aEndIso);
  const bStart = Date.parse(bStartIso);
  const bEnd = Date.parse(bEndIso);
  return aStart < bEnd && bStart < aEnd;
}

export function buildCandidateWindows(
  availability: TutorAvailabilityRecord,
  sessionDurationMinutes = 60,
): { start_time: string; end_time: string }[] {
  const startMin = parseTimeToMinutes(availability.start_time);
  const endMin = parseTimeToMinutes(availability.end_time);
  const windows: { start_time: string; end_time: string }[] = [];

  for (let cursor = startMin; cursor + sessionDurationMinutes <= endMin; cursor += 60) {
    windows.push({
      start_time: formatMinutesToTime(cursor),
      end_time: formatMinutesToTime(cursor + sessionDurationMinutes),
    });
  }

  return windows;
}

export function computeNextOccurrenceIso(
  dayOfWeek: TutorAvailabilityRecord['day_of_week'],
  startTime: string,
  endTime: string,
  referenceDate: Date,
): { startIso: string; endIso: string } {
  const targetDow = DAY_INDEX[dayOfWeek];
  const refDow = referenceDate.getUTCDay();
  let daysAhead = (targetDow - refDow + 7) % 7;
  if (daysAhead === 0) {
    daysAhead = 7;
  }

  const base = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate() + daysAhead,
      0,
      0,
      0,
      0,
    ),
  );

  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  const startDate = new Date(base.getTime() + startMin * 60_000);
  const endDate = new Date(base.getTime() + endMin * 60_000);

  return {
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
  };
}

export interface MatchDecisionSummary {
  totalTutorsChecked: number;
  eligibleTutorsFound: number;
  excludedInactive: number;
  excludedSubjectMismatch: number;
  excludedGradeUnsupported: number;
  excludedTrainingConflict: number;
  excludedBookingConflict: number;
  excludedRejectedOffer: number;
}

export interface RankedCandidate {
  tutor: TutorRecord;
  availability: TutorAvailabilityRecord;
  subject: string;
  proposedStart: string;
  proposedEnd: string;
  slotLabel: string;
  matchScore: number;
  sameDayAsTraining: boolean;
}

const TUTOR_MATCH_SYSTEM_PROMPT = [
  'You are Tutor Match Agent for Golden Boots.',
  'Write one concise 1-2 sentence match_reason (10-260 chars) using ONLY the verified tutor, subject, grade, slot, and score provided.',
  'Never invent availability, never confirm a booking, and never contact the child.',
  'Return strict JSON: {"match_reason": "..."}.',
].join(' ');

function buildDeterministicMatchReason(candidate: RankedCandidate, grade: number): string {
  const conflictNote = candidate.sameDayAsTraining
    ? 'scheduled outside your football training hours'
    : 'on a football recovery day with zero training overlap';
  return `${candidate.tutor.tutor_display_name} supports Grade ${String(grade)} ${candidate.subject} at ${candidate.slotLabel}, ${conflictNote} (score ${String(candidate.matchScore)}/100).`.slice(
    0,
    260,
  );
}

export function findAndRankTutorCandidates(params: {
  player: PlayerRecord;
  tutors: readonly TutorRecord[];
  availabilities: readonly TutorAvailabilityRecord[];
  activeBookings: readonly BookingRecord[];
  rejectedOffers?: readonly MatchOfferRecord[];
  preferredSubject?: string;
  referenceDate?: Date;
  scoring?: TutorMatchScoringConfig;
}): { candidates: RankedCandidate[]; decisionSummary: MatchDecisionSummary } {
  const {
    player,
    tutors,
    availabilities,
    activeBookings,
    rejectedOffers = [],
    preferredSubject,
    referenceDate = new Date(),
    scoring = DEFAULT_MATCH_SCORING,
  } = params;

  const targetSubjects = preferredSubject
    ? [preferredSubject]
    : player.weak_subjects;

  const summary: MatchDecisionSummary = {
    totalTutorsChecked: tutors.length,
    eligibleTutorsFound: 0,
    excludedInactive: 0,
    excludedSubjectMismatch: 0,
    excludedGradeUnsupported: 0,
    excludedTrainingConflict: 0,
    excludedBookingConflict: 0,
    excludedRejectedOffer: 0,
  };

  const candidates: RankedCandidate[] = [];
  const trainingDays = new Set<TimeSlot['day']>(player.training_slots.map((s) => s.day));

  for (const tutor of tutors) {
    if (tutor.active_status !== 'ACTIVE') {
      summary.excludedInactive += 1;
      continue;
    }

    const matchedSubjectIndex = targetSubjects.findIndex((reqSubj) =>
      tutor.subjects.some((ts) => ts.toLowerCase() === reqSubj.toLowerCase()),
    );
    if (matchedSubjectIndex === -1) {
      summary.excludedSubjectMismatch += 1;
      continue;
    }
    const matchedSubject = targetSubjects[matchedSubjectIndex] ?? targetSubjects[0] ?? 'General';

    if (!tutor.grades_supported.includes(player.grade)) {
      summary.excludedGradeUnsupported += 1;
      continue;
    }

    const tutorSlots = availabilities.filter((a) => a.tutor_id === tutor.tutor_id);
    if (tutorSlots.length === 0) {
      continue;
    }

    let tutorEligibleCount = 0;

    for (const avail of tutorSlots) {
      const windows = buildCandidateWindows(avail, 60);
      for (const win of windows) {
        const winStartMin = parseTimeToMinutes(win.start_time);
        const winEndMin = parseTimeToMinutes(win.end_time);

        const hasTrainingOverlap = player.training_slots.some(
          (ts) =>
            ts.day === avail.day_of_week &&
            timeRangesOverlap(
              winStartMin,
              winEndMin,
              parseTimeToMinutes(ts.start_time),
              parseTimeToMinutes(ts.end_time),
            ),
        );

        if (hasTrainingOverlap) {
          summary.excludedTrainingConflict += 1;
          continue;
        }

        const { startIso, endIso } = computeNextOccurrenceIso(
          avail.day_of_week,
          win.start_time,
          win.end_time,
          referenceDate,
        );

        const hasBookingOverlap = activeBookings.some(
          (bkg) =>
            (bkg.tutor_id === tutor.tutor_id || bkg.player_id === player.player_id) &&
            isoTimestampsOverlap(startIso, endIso, bkg.start_at, bkg.end_at),
        );

        if (hasBookingOverlap) {
          summary.excludedBookingConflict += 1;
          continue;
        }

        const wasRejected = rejectedOffers.some(
          (off) =>
            off.tutor_id === tutor.tutor_id &&
            off.subject.toLowerCase() === matchedSubject.toLowerCase() &&
            off.proposed_start === startIso,
        );

        if (wasRejected) {
          summary.excludedRejectedOffer += 1;
          continue;
        }

        const minGrade = Math.min(...tutor.grades_supported);
        const maxGrade = Math.max(...tutor.grades_supported);
        const gradeInside = player.grade > minGrade && player.grade < maxGrade;
        const sameDay = trainingDays.has(avail.day_of_week);

        const rawScore =
          (matchedSubjectIndex === 0
            ? scoring.primarySubjectWeight
            : scoring.secondarySubjectWeight) +
          (gradeInside ? scoring.gradeCenterWeight : scoring.gradeEdgeWeight) +
          (sameDay ? scoring.sameDayNoConflictWeight : scoring.nonTrainingDayWeight) +
          (tutorSlots.length > 1 ? scoring.multiSlotBonusWeight : 0);

        const matchScore = Math.min(100, Math.max(0, rawScore));

        candidates.push({
          tutor,
          availability: avail,
          subject: matchedSubject,
          proposedStart: startIso,
          proposedEnd: endIso,
          slotLabel: `${avail.day_of_week} ${win.start_time}-${win.end_time} ${avail.timezone}`,
          matchScore,
          sameDayAsTraining: sameDay,
        });
        tutorEligibleCount += 1;
      }
    }

    if (tutorEligibleCount > 0) {
      summary.eligibleTutorsFound += 1;
    }
  }

  candidates.sort((a, b) => {
    if (b.matchScore !== a.matchScore) {
      return b.matchScore - a.matchScore;
    }
    return a.proposedStart.localeCompare(b.proposedStart);
  });

  return { candidates, decisionSummary: summary };
}

export interface RunTutorMatchOptions {
  playerId: string;
  correlationId?: string;
  eventId?: string;
  preferredSubject?: string;
  referenceDate?: Date;
  llmInvoker?: StructuredLlmInvoker;
}

export interface TutorMatchAgentOutput {
  matched: boolean;
  offer?: MatchOfferRecord;
  proposed_slot?: string;
  reason_source?: 'llm' | 'deterministic-template';
  decision_summary: MatchDecisionSummary;
  emitted_event?: EventEnvelope;
  execution_id: string;
  duplicate: boolean;
  n8n_dispatched: boolean;
}

export async function runTutorMatchAgent(
  db: GoldenBootsDb,
  appEnv: AppEnv,
  options: RunTutorMatchOptions,
): Promise<TutorMatchAgentOutput> {
  const player = await db.players.getById(options.playerId);
  if (!player) {
    throw new ValidationInputError(`Player "${options.playerId}" was not found`);
  }
  if (player.consent_status !== 'GRANTED') {
    throw new ConsentRequiredError(
      `Tutor Match Agent blocked: player "${player.player_id}" lacks GRANTED consent.`,
    );
  }

  const triggerEnvelope = createEventEnvelope({
    eventName: 'PLAYER_PROFILE_CREATED',
    playerId: player.player_id,
    ...(options.correlationId ? { correlationId: options.correlationId } : {}),
    ...(options.eventId ? { eventId: options.eventId } : {}),
    payload: {
      grade: player.grade,
      weak_subjects: player.weak_subjects,
      ...(options.preferredSubject ? { preferred_subject: options.preferredSubject } : {}),
    },
  });

  let capturedDecisionSummary: MatchDecisionSummary = {
    totalTutorsChecked: 0,
    eligibleTutorsFound: 0,
    excludedInactive: 0,
    excludedSubjectMismatch: 0,
    excludedGradeUnsupported: 0,
    excludedTrainingConflict: 0,
    excludedBookingConflict: 0,
    excludedRejectedOffer: 0,
  };

  const logged = await runWithAgentLogging<{
    matched: boolean;
    offer?: MatchOfferRecord;
    proposedSlot?: string;
    reasonSource?: 'llm' | 'deterministic-template';
    decisionSummary: MatchDecisionSummary;
    emittedEvent?: EventEnvelope;
    n8nDispatched: boolean;
  }>(db, 'Tutor Match Agent', triggerEnvelope, async () => {
    const [tutors, availabilities, allBookings, playerOffers] = await Promise.all([
      db.tutors.list(),
      db.tutorAvailability.list(),
      db.bookings.list(),
      db.matchOffers.listByPlayerId(player.player_id),
    ]);

    const activeBookings = allBookings.filter(
      (b) =>
        b.booking_status === 'CONFIRMED' ||
        b.booking_status === 'RESCHEDULED' ||
        b.booking_status === 'PENDING_PARENT_APPROVAL',
    );
    const rejectedOffers = playerOffers.filter(
      (o) => o.approval_status === 'REJECTED' || o.approval_status === 'EXPIRED',
    );

    const { candidates, decisionSummary } = findAndRankTutorCandidates({
      player,
      tutors,
      availabilities,
      activeBookings,
      rejectedOffers,
      ...(options.preferredSubject ? { preferredSubject: options.preferredSubject } : {}),
      ...(options.referenceDate ? { referenceDate: options.referenceDate } : {}),
    });
    capturedDecisionSummary = decisionSummary;

    const top = candidates[0];
    if (!top) {
      return {
        result: {
          matched: false,
          decisionSummary,
          n8nDispatched: false,
        },
        outputRef: 'NO_ELIGIBLE_TUTOR',
      };
    }

    let matchReason: string;
    let reasonSource: 'llm' | 'deterministic-template';
    const invoker = options.llmInvoker ?? (appEnv.LLM_API_KEY ? invokeGeminiStructuredJson : null);
    // Injected invoker = test mode: errors propagate so callers can assert on them.
    // Default real invoker: any LLM failure falls back to the deterministic reason silently.
    const isDefaultInvoker = !options.llmInvoker;

    if (invoker) {
      try {
        const llmRes = await invoker({
          apiKey: appEnv.LLM_API_KEY ?? 'injected-test-key',
          systemPrompt: TUTOR_MATCH_SYSTEM_PROMPT,
          userPrompt: JSON.stringify({
            tutor_display_name: top.tutor.tutor_display_name,
            subject: top.subject,
            grade: player.grade,
            proposed_slot: top.slotLabel,
            match_score: top.matchScore,
            same_day_as_training: top.sameDayAsTraining,
          }),
          outputSchema: matchReasonOutputSchema,
        });
        matchReason = llmRes.data.match_reason;
        reasonSource = 'llm';
      } catch (err) {
        if (!isDefaultInvoker) throw err; // let test assertions see the error
        // Real LLM unavailable → fall back silently to deterministic reason
        matchReason = buildDeterministicMatchReason(top, player.grade);
        reasonSource = 'deterministic-template';
      }
    } else {
      matchReason = buildDeterministicMatchReason(top, player.grade);
      reasonSource = 'deterministic-template';
    }
    const now = options.referenceDate ?? new Date();
    const expiresAt = new Date(now.getTime() + 48 * 3_600_000).toISOString();

    // Guardrail: ALWAYS save with PENDING_PARENT_APPROVAL; NEVER confirm booking here.
    const savedOffer = await db.matchOffers.create({
      offer_id: createStableId('OFF'),
      player_id: player.player_id,
      tutor_id: top.tutor.tutor_id,
      subject: top.subject,
      proposed_start: top.proposedStart,
      proposed_end: top.proposedEnd,
      match_score: top.matchScore,
      match_reason: matchReason,
      approval_status: 'PENDING_PARENT_APPROVAL',
      expires_at: expiresAt,
    });

    const emittedEvent = createEventEnvelope({
      eventName: 'TUTOR_OFFER_CREATED',
      playerId: player.player_id,
      correlationId: triggerEnvelope.correlation_id,
      payload: {
        offer_id: savedOffer.offer_id,
        tutor_id: savedOffer.tutor_id,
        subject: savedOffer.subject,
        proposed_slot: top.slotLabel,
        match_score: savedOffer.match_score,
        match_reason: savedOffer.match_reason,
        approval_status: savedOffer.approval_status,
      },
    });

    let n8nDispatched = false;
    if (appEnv.N8N_BASE_URL && appEnv.N8N_WEBHOOK_SECRET) {
      try {
        await dispatchEventToN8n(appEnv, '/webhook/golden-boots/tutor-match', emittedEvent);
        n8nDispatched = true;
      } catch {
        // n8n is optional — a dispatch failure must not block the offer response
      }
    }

    return {
      result: {
        matched: true,
        offer: savedOffer,
        proposedSlot: top.slotLabel,
        reasonSource,
        decisionSummary,
        emittedEvent,
        n8nDispatched,
      },
      outputRef: savedOffer.offer_id,
    };
  });

  if (logged.duplicate || !logged.result) {
    return {
      matched: false,
      decision_summary: capturedDecisionSummary,
      execution_id: logged.log.execution_id,
      duplicate: true,
      n8n_dispatched: false,
    };
  }

  return {
    matched: logged.result.matched,
    ...(logged.result.offer ? { offer: logged.result.offer } : {}),
    ...(logged.result.proposedSlot ? { proposed_slot: logged.result.proposedSlot } : {}),
    ...(logged.result.reasonSource ? { reason_source: logged.result.reasonSource } : {}),
    decision_summary: logged.result.decisionSummary,
    ...(logged.result.emittedEvent ? { emitted_event: logged.result.emittedEvent } : {}),
    execution_id: logged.log.execution_id,
    duplicate: false,
    n8n_dispatched: logged.result.n8nDispatched,
  };
}
