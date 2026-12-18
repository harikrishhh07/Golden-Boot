export type AgentName =
  | 'Profile Agent'
  | 'Tutor Match Agent'
  | 'Class Assistant'
  | 'Progress Agent'
  | 'Football Coach'
  | 'Coach Agent'
  | 'Performance Agent';

export type CoreEventName =
  | 'PLAYER_PROFILE_CREATED'
  | 'TUTOR_OFFER_CREATED'
  | 'PARENT_APPROVAL_RECEIVED'
  | 'BOOKING_CONFIRMED'
  | 'CLASS_FEEDBACK_SUBMITTED'
  | 'PROGRESS_REPORT_CREATED'
  | 'FOOTBALL_PLAN_CREATED'
  | 'COACH_ASSESSMENT_SUBMITTED'
  | 'PERFORMANCE_REPORT_CREATED';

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

export interface HealthStatus {
  service: 'golden-boots-api';
  status: 'healthy';
  phase: 'phase-1-foundation';
  dataAdapter: 'mock' | 'sheets';
  integrations: {
    n8nConfigured: boolean;
    sheetsConfigured: boolean;
    llmConfigured: boolean;
  };
}
