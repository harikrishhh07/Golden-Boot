import type { z } from 'zod';
import {
  agentLogRecordSchema,
  bookingRecordSchema,
  feedbackRecordSchema,
  footballPlanRecordSchema,
  matchOfferRecordSchema,
  parentRecordSchema,
  playerRecordSchema,
  progressReportRecordSchema,
  tutorAvailabilityRecordSchema,
  tutorRecordSchema,
} from './schemas.js';

export type SheetTabName =
  | 'Players'
  | 'Parents'
  | 'Tutors'
  | 'Tutor_Availability'
  | 'Match_Offers'
  | 'Bookings'
  | 'Feedback'
  | 'Progress_Reports'
  | 'Football_Plans'
  | 'Agent_Logs';

export interface SheetTabDefinition<T extends Record<string, unknown>> {
  name: SheetTabName;
  idColumn: keyof T & string;
  columns: readonly (keyof T & string)[];
  jsonColumns?: readonly (keyof T & string)[];
  numberColumns?: readonly (keyof T & string)[];
  booleanColumns?: readonly (keyof T & string)[];
  schema: z.ZodType<T>;
}

function defineTab<T extends Record<string, unknown>>(
  def: SheetTabDefinition<T>,
): SheetTabDefinition<T> {
  return def;
}

export const SHEET_TABS = {
  Players: defineTab({
    name: 'Players',
    idColumn: 'player_id',
    columns: [
      'player_id',
      'first_name',
      'grade',
      'football_level',
      'training_slots',
      'weak_subjects',
      'strong_subjects',
      'parent_id',
      'consent_status',
      'profile_status',
    ],
    jsonColumns: ['training_slots', 'weak_subjects', 'strong_subjects'],
    numberColumns: ['grade'],
    schema: playerRecordSchema,
  }),
  Parents: defineTab({
    name: 'Parents',
    idColumn: 'parent_id',
    columns: [
      'parent_id',
      'parent_name',
      'parent_email',
      'consent_timestamp',
      'consent_version',
      'account_status',
    ],
    schema: parentRecordSchema,
  }),
  Tutors: defineTab({
    name: 'Tutors',
    idColumn: 'tutor_id',
    columns: [
      'tutor_id',
      'tutor_display_name',
      'subjects',
      'grades_supported',
      'tutor_email',
      'meeting_link',
      'active_status',
    ],
    jsonColumns: ['subjects', 'grades_supported'],
    schema: tutorRecordSchema,
  }),
  Tutor_Availability: defineTab({
    name: 'Tutor_Availability',
    idColumn: 'availability_id',
    columns: [
      'availability_id',
      'tutor_id',
      'day_of_week',
      'start_time',
      'end_time',
      'timezone',
    ],
    schema: tutorAvailabilityRecordSchema,
  }),
  Match_Offers: defineTab({
    name: 'Match_Offers',
    idColumn: 'offer_id',
    columns: [
      'offer_id',
      'player_id',
      'tutor_id',
      'subject',
      'proposed_start',
      'proposed_end',
      'match_score',
      'match_reason',
      'approval_status',
      'expires_at',
    ],
    numberColumns: ['match_score'],
    schema: matchOfferRecordSchema,
  }),
  Bookings: defineTab({
    name: 'Bookings',
    idColumn: 'booking_id',
    columns: [
      'booking_id',
      'offer_id',
      'player_id',
      'tutor_id',
      'start_at',
      'end_at',
      'booking_status',
      'parent_approval_at',
    ],
    schema: bookingRecordSchema,
  }),
  Feedback: defineTab({
    name: 'Feedback',
    idColumn: 'feedback_id',
    columns: [
      'feedback_id',
      'booking_id',
      'attended',
      'understanding_rating',
      'tutor_rating',
      'homework_status',
      'parent_comment',
      'submitted_at',
    ],
    numberColumns: ['understanding_rating', 'tutor_rating'],
    booleanColumns: ['attended'],
    schema: feedbackRecordSchema,
  }),
  Progress_Reports: defineTab({
    name: 'Progress_Reports',
    idColumn: 'report_id',
    columns: [
      'report_id',
      'player_id',
      'evidence_window',
      'strengths',
      'improvement_areas',
      'next_steps',
      'generated_at',
    ],
    jsonColumns: ['strengths', 'improvement_areas', 'next_steps'],
    schema: progressReportRecordSchema,
  }),
  Football_Plans: defineTab({
    name: 'Football_Plans',
    idColumn: 'plan_id',
    columns: [
      'plan_id',
      'player_id',
      'week_start',
      'drills',
      'wellbeing_tips',
      'rest_notes',
      'generated_at',
    ],
    jsonColumns: ['drills', 'wellbeing_tips'],
    schema: footballPlanRecordSchema,
  }),
  Agent_Logs: defineTab({
    name: 'Agent_Logs',
    idColumn: 'execution_id',
    columns: [
      'execution_id',
      'agent_name',
      'event_name',
      'player_id',
      'correlation_id',
      'status',
      'started_at',
      'completed_at',
      'output_ref',
      'error_summary',
    ],
    schema: agentLogRecordSchema,
  }),
};

export function serializeRow<T extends Record<string, unknown>>(
  def: SheetTabDefinition<T>,
  record: T,
): string[] {
  const jsonCols = new Set<string>(def.jsonColumns ?? []);
  return def.columns.map((col) => {
    const val = record[col];
    if (jsonCols.has(col)) {
      return JSON.stringify(val);
    }
    if (typeof val === 'boolean') {
      return val ? 'true' : 'false';
    }
    if (typeof val === 'number') {
      return String(val);
    }
    return typeof val === 'string' ? val : '';
  });
}

export function deserializeRow<T extends Record<string, unknown>>(
  def: SheetTabDefinition<T>,
  cells: readonly string[],
): T {
  const jsonCols = new Set<string>(def.jsonColumns ?? []);
  const numCols = new Set<string>(def.numberColumns ?? []);
  const boolCols = new Set<string>(def.booleanColumns ?? []);

  const rawObj: Record<string, unknown> = {};
  def.columns.forEach((col, index) => {
    const cell = cells[index] ?? '';
    if (jsonCols.has(col)) {
      rawObj[col] = cell ? (JSON.parse(cell) as unknown) : [];
    } else if (numCols.has(col)) {
      rawObj[col] = Number(cell);
    } else if (boolCols.has(col)) {
      rawObj[col] = cell.toLowerCase() === 'true';
    } else {
      rawObj[col] = cell;
    }
  });

  return def.schema.parse(rawObj);
}
