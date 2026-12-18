export interface ApiSuccess<T> {
  ok: true;
  data: T;
  timestamp: string;
}

export interface ApiError {
  ok: false;
  error: {
    code: string;
    message: string;
  };
  timestamp: string;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export interface HealthStatus {
  service: 'golden-boots-api';
  status: 'healthy';
  phase: string;
  dataAdapter: 'mock' | 'sheets';
  integrations: {
    n8nConfigured: boolean;
    sheetsConfigured: boolean;
    llmConfigured: boolean;
  };
}

export interface TimeSlotDto {
  day: string;
  start_time: string;
  end_time: string;
  timezone: string;
}

export interface PlayerRecordDto {
  player_id: string;
  first_name: string;
  grade: number;
  football_level: 'DEVELOPMENT' | 'CLUB_INTERMEDIATE' | 'ACADEMY_ELITE';
  training_slots: TimeSlotDto[];
  weak_subjects: string[];
  strong_subjects: string[];
  parent_id: string;
  consent_status: 'PENDING' | 'GRANTED' | 'REVOKED';
  profile_status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
}

export interface ParentRegistrationPayload {
  parent_name: string;
  parent_email: string;
  first_name: string;
  grade: number;
  football_level: string;
  training_slots: string;
  weak_subjects: string;
  strong_subjects: string;
  consent_accepted: boolean;
}

export interface RegisterPlayerResponse {
  parent: {
    parent_id: string;
    parent_name: string;
    consent_timestamp: string;
    consent_version: string;
    account_status: string;
  };
  player: PlayerRecordDto;
  profile_agent: {
    player_id: string;
    grade: number;
    football_level: string;
    training_slots: TimeSlotDto[];
    weak_subjects: string[];
    strong_subjects: string[];
    profile_summary: string;
    summary_source: 'llm' | 'deterministic-template';
    correlation_id: string;
  } | null;
  emitted_event: {
    event_id: string;
    event_name: string;
    created_at: string;
    player_id: string;
    correlation_id: string;
  } | null;
  execution_id: string;
  n8n_dispatched: boolean;
}

export interface MatchOfferDto {
  offer_id: string;
  player_id: string;
  tutor_id: string;
  tutor_display_name?: string;
  subject: string;
  proposed_start: string;
  proposed_end: string;
  match_score: number;
  match_reason: string;
  approval_status: 'OFFERED' | 'PENDING_PARENT_APPROVAL' | 'CONFIRMED' | 'REJECTED' | 'EXPIRED';
  expires_at: string;
  approval_token?: string | null;
}

export interface TutorMatchResponse {
  matched: boolean;
  offer?: MatchOfferDto;
  proposed_slot?: string;
  reason_source?: 'llm' | 'deterministic-template';
  approval_token?: string | null;
  tutor_display_name?: string | null;
  execution_id: string;
  duplicate: boolean;
  n8n_dispatched: boolean;
}

export interface BookingDto {
  booking_id: string;
  offer_id: string;
  player_id: string;
  tutor_id: string;
  tutor_display_name?: string;
  start_at: string;
  end_at: string;
  booking_status: 'PENDING_PARENT_APPROVAL' | 'CONFIRMED' | 'RESCHEDULED' | 'CANCELLED' | 'COMPLETED';
  parent_approval_at: string;
}

export interface ApproveOfferResponse {
  offer: MatchOfferDto;
  booking: BookingDto;
  approvedByParentId: string;
  approvedAt: string;
  bookingConfirmedEvent: {
    event_id: string;
    event_name: string;
    correlation_id: string;
  };
  class_assistant?: {
    message_id: string;
    reminder_status: string;
    feedback_url: string;
  } | null;
  class_assistant_error?: string | null;
}

export interface RejectOfferResponse {
  offer: MatchOfferDto;
  rejectedByParentId: string;
  rejectedAt: string;
  alternativeMatch: TutorMatchResponse;
}

export interface FeedbackSubmissionPayload {
  booking_id: string;
  parent_id?: string;
  attended: boolean;
  understanding_rating: number;
  tutor_rating: number;
  homework_status: 'COMPLETED' | 'PARTIAL' | 'PENDING' | 'NOT_ASSIGNED';
  parent_comment: string;
}

export interface ProgressReportDto {
  report_id: string;
  player_id: string;
  evidence_window: string;
  strengths: string[];
  improvement_areas: string[];
  next_steps: string[];
  generated_at: string;
}

export interface SubmitFeedbackResponse {
  feedback: {
    feedback_id: string;
    booking_id: string;
    submitted_at: string;
  };
  booking: BookingDto;
  progress_agent: {
    duplicate: boolean;
    report?: ProgressReportDto;
    structured_output?: {
      observed_progress: {
        measured_facts: string[];
        subjective_notes: string[];
      };
      strengths: string[];
      improvement_areas: string[];
      next_steps: string[];
    };
    report_source?: 'llm' | 'deterministic-template';
    execution_id: string;
  };
}

export interface FootballDrillDto {
  day: string;
  session: string;
  duration_minutes: number;
}

export interface FootballPlanDto {
  plan_id: string;
  player_id: string;
  week_start: string;
  drills: FootballDrillDto[];
  wellbeing_tips: string[];
  rest_notes: string;
  generated_at: string;
}

export interface FootballCoachResponse {
  duplicate: boolean;
  pain_escalation_triggered: boolean;
  plan?: FootballPlanDto;
  structured_output?: {
    weekly_focus: string;
    drills: FootballDrillDto[];
    general_wellbeing_tips: string[];
    rest_notes: string;
    safety_notice: string;
  };
  plan_source?: 'llm' | 'vetted-deterministic' | 'safety-escalation';
  execution_id: string;
}

export interface TutorSummaryDto {
  tutor_id: string;
  tutor_display_name: string;
  subjects: string[];
  grades_supported: number[];
  active_status: string;
}

export interface TutorAssignmentDto {
  booking_id: string;
  player_id: string;
  player_first_name: string;
  player_grade: number | null;
  subject: string;
  start_at: string;
  end_at: string;
  booking_status: string;
  communication_scope: string;
}

export interface TutorDashboardDto {
  tutor: TutorSummaryDto;
  assignments: TutorAssignmentDto[];
  authorized_reports: ProgressReportDto[];
}

export interface NamedAgentStatusDto {
  agent_name:
    | 'Profile Agent'
    | 'Tutor Match Agent'
    | 'Class Assistant'
    | 'Progress Agent'
    | 'Football Coach'
    | 'Coach Agent'
    | 'Performance Agent';
  status: 'STARTED' | 'SUCCESS' | 'FAILED' | 'SKIPPED_DUPLICATE' | 'NEVER_RUN';
  last_run_at: string | null;
  trigger_event: string | null;
  player_id: string | null;
  correlation_id: string | null;
  output_ref: string | null;
  error_summary: string;
}

export interface AgentLogDto {
  execution_id: string;
  agent_name: string;
  event_name: string;
  player_id: string;
  correlation_id: string;
  status: 'STARTED' | 'SUCCESS' | 'FAILED' | 'SKIPPED_DUPLICATE';
  started_at: string;
  completed_at: string;
  output_ref: string;
  error_summary: string;
}

// ---------------------------------------------------------------------------
// Coach Assessment
// ---------------------------------------------------------------------------

export interface CoachSubmissionDto {
  id: string;
  class_instance_id: string;
  class_id: string;
  class_date: string;
  coach_id: string;
  coach_name: string;
  team_id: string;
  player_id: string;
  player_name: string;
  attendance_status: 'Present' | 'Absent' | 'Late' | 'Excused';
  effort?: string;
  discipline_focus?: string;
  passing?: string;
  dribbling?: string;
  shooting?: string;
  ball_control?: string;
  strengths_observed?: string;
  areas_to_improve?: string;
  coach_comments?: string;
  fitness_test_due?: 'Yes' | 'No';
  fitness_test_name?: string;
  fitness_result?: string;
  sprint_test_due?: 'Yes' | 'No';
  sprint_distance_m?: string;
  sprint_time_seconds?: string;
  technical_average: number | null;
  received_at: string;
}

export interface CoachPlayerSummaryDto {
  player_id: string;
  player_name: string;
  submissions: number;
  latest_attendance: string;
  latest_effort: string | null;
  avg_technical: number | null;
  latest_fitness: string | null;
  latest_submission: string;
}

export interface CoachPilotPlayerDto {
  id: string;
  name: string;
}
