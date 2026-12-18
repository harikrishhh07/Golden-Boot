import { randomUUID } from 'node:crypto';
import { z } from 'zod';

/**
 * ISO 8601 timestamp with explicit timezone offset (e.g., 2026-12-15T18:00:00Z or +05:30).
 */
export const isoTimestampSchema = z.string().datetime({ offset: true });

export const idSchema = (prefix: string) =>
  z
    .string()
    .trim()
    .min(3)
    .refine((val) => val.startsWith(prefix), {
      message: `ID must start with "${prefix}"`,
    });

export function createStableId(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

export const footballLevelSchema = z.enum([
  'DEVELOPMENT',
  'CLUB_INTERMEDIATE',
  'ACADEMY_ELITE',
]);

export const consentStatusSchema = z.enum(['PENDING', 'GRANTED', 'REVOKED']);
export const profileStatusSchema = z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']);
export const accountStatusSchema = z.enum(['ACTIVE', 'SUSPENDED']);
export const tutorActiveStatusSchema = z.enum(['ACTIVE', 'INACTIVE']);

export const approvalStatusSchema = z.enum([
  'OFFERED',
  'PENDING_PARENT_APPROVAL',
  'CONFIRMED',
  'REJECTED',
  'EXPIRED',
]);

export const bookingStatusSchema = z.enum([
  'PENDING_PARENT_APPROVAL',
  'CONFIRMED',
  'RESCHEDULED',
  'CANCELLED',
  'COMPLETED',
]);

export const homeworkStatusSchema = z.enum([
  'COMPLETED',
  'PARTIAL',
  'PENDING',
  'NOT_ASSIGNED',
]);

export const agentNameSchema = z.enum([
  'Profile Agent',
  'Tutor Match Agent',
  'Class Assistant',
  'Progress Agent',
  'Football Coach',
  'Coach Agent',
  'Performance Agent',
  'Connectivity Test',
]);

export const agentLogStatusSchema = z.enum([
  'STARTED',
  'SUCCESS',
  'FAILED',
  'SKIPPED_DUPLICATE',
]);

export const dayOfWeekSchema = z.enum([
  'MON',
  'TUE',
  'WED',
  'THU',
  'FRI',
  'SAT',
  'SUN',
]);

export const timeSlotSchema = z.object({
  day: dayOfWeekSchema,
  start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Expected HH:MM 24-hour format'),
  end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Expected HH:MM 24-hour format'),
  timezone: z.string().min(1),
});

export const drillItemSchema = z.object({
  day: dayOfWeekSchema,
  session: z.string().min(1),
  duration_minutes: z.number().int().min(5).max(120),
});

/**
 * 1. Players tab
 */
export const playerRecordSchema = z
  .object({
    player_id: idSchema('PLR'),
    first_name: z.string().trim().min(1).max(60),
    grade: z.number().int().min(6).max(12),
    football_level: footballLevelSchema,
    training_slots: z.array(timeSlotSchema).min(1),
    weak_subjects: z.array(z.string().trim().min(1)).min(1),
    strong_subjects: z.array(z.string().trim().min(1)),
    parent_id: idSchema('PAR'),
    consent_status: consentStatusSchema,
    profile_status: profileStatusSchema,
  })
  .strict();

/**
 * 2. Parents tab
 */
export const parentRecordSchema = z
  .object({
    parent_id: idSchema('PAR'),
    parent_name: z.string().trim().min(2).max(100),
    parent_email: z.string().trim().email(),
    consent_timestamp: isoTimestampSchema,
    consent_version: z.string().trim().min(1),
    account_status: accountStatusSchema,
  })
  .strict();

/**
 * 3. Tutors tab
 */
export const tutorRecordSchema = z
  .object({
    tutor_id: idSchema('TUT'),
    tutor_display_name: z.string().trim().min(2).max(100),
    subjects: z.array(z.string().trim().min(1)).min(1),
    grades_supported: z.array(z.number().int().min(6).max(12)).min(1),
    tutor_email: z.string().trim().email(),
    meeting_link: z.string().url(),
    active_status: tutorActiveStatusSchema,
  })
  .strict();

/**
 * 4. Tutor_Availability tab
 */
export const tutorAvailabilityRecordSchema = z
  .object({
    availability_id: idSchema('AVL'),
    tutor_id: idSchema('TUT'),
    day_of_week: dayOfWeekSchema,
    start_time: z.string().regex(/^\d{2}:\d{2}$/),
    end_time: z.string().regex(/^\d{2}:\d{2}$/),
    timezone: z.string().min(1),
  })
  .strict();

/**
 * 5. Match_Offers tab
 */
export const matchOfferRecordSchema = z
  .object({
    offer_id: idSchema('OFF'),
    player_id: idSchema('PLR'),
    tutor_id: idSchema('TUT'),
    subject: z.string().trim().min(1),
    proposed_start: isoTimestampSchema,
    proposed_end: isoTimestampSchema,
    match_score: z.number().int().min(0).max(100),
    match_reason: z.string().trim().min(1),
    approval_status: approvalStatusSchema,
    expires_at: isoTimestampSchema,
  })
  .strict();

/**
 * 6. Bookings tab
 */
export const bookingRecordSchema = z
  .object({
    booking_id: idSchema('BKG'),
    offer_id: idSchema('OFF'),
    player_id: idSchema('PLR'),
    tutor_id: idSchema('TUT'),
    start_at: isoTimestampSchema,
    end_at: isoTimestampSchema,
    booking_status: bookingStatusSchema,
    parent_approval_at: isoTimestampSchema,
  })
  .strict();

/**
 * 7. Feedback tab
 */
export const feedbackRecordSchema = z
  .object({
    feedback_id: idSchema('FBK'),
    booking_id: idSchema('BKG'),
    attended: z.boolean(),
    understanding_rating: z.number().int().min(1).max(5),
    tutor_rating: z.number().int().min(1).max(5),
    homework_status: homeworkStatusSchema,
    parent_comment: z.string().trim().max(1000),
    submitted_at: isoTimestampSchema,
  })
  .strict();

/**
 * 8. Progress_Reports tab
 */
export const progressReportRecordSchema = z
  .object({
    report_id: idSchema('RPT'),
    player_id: idSchema('PLR'),
    evidence_window: z.string().trim().min(1),
    strengths: z.array(z.string().trim().min(1)).min(1),
    improvement_areas: z.array(z.string().trim().min(1)).min(1),
    next_steps: z.array(z.string().trim().min(1)).min(1),
    generated_at: isoTimestampSchema,
  })
  .strict();

/**
 * 9. Football_Plans tab
 */
export const footballPlanRecordSchema = z
  .object({
    plan_id: idSchema('FBP'),
    player_id: idSchema('PLR'),
    week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
    drills: z.array(drillItemSchema).min(1),
    wellbeing_tips: z.array(z.string().trim().min(1)).min(1),
    rest_notes: z.string().trim().min(1),
    generated_at: isoTimestampSchema,
  })
  .strict();

/**
 * 10. Agent_Logs tab
 */
export const agentLogRecordSchema = z
  .object({
    execution_id: idSchema('EXE'),
    agent_name: agentNameSchema,
    event_name: z.string().trim().min(1),
    player_id: z.string().trim().min(1),
    correlation_id: z.string().trim().min(1),
    status: agentLogStatusSchema,
    started_at: isoTimestampSchema,
    completed_at: isoTimestampSchema,
    output_ref: z.string().trim(),
    error_summary: z.string().trim(),
  })
  .strict();

export type TimeSlot = z.infer<typeof timeSlotSchema>;
export type DrillItem = z.infer<typeof drillItemSchema>;
export type PlayerRecord = z.infer<typeof playerRecordSchema>;
export type ParentRecord = z.infer<typeof parentRecordSchema>;
export type TutorRecord = z.infer<typeof tutorRecordSchema>;
export type TutorAvailabilityRecord = z.infer<typeof tutorAvailabilityRecordSchema>;
export type MatchOfferRecord = z.infer<typeof matchOfferRecordSchema>;
export type BookingRecord = z.infer<typeof bookingRecordSchema>;
export type FeedbackRecord = z.infer<typeof feedbackRecordSchema>;
export type ProgressReportRecord = z.infer<typeof progressReportRecordSchema>;
export type FootballPlanRecord = z.infer<typeof footballPlanRecordSchema>;
export type AgentLogRecord = z.infer<typeof agentLogRecordSchema>;
