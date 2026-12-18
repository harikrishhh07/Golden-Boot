import type {
  AgentLogDto,
  ApiResponse,
  ApproveOfferResponse,
  BookingDto,
  FeedbackSubmissionPayload,
  FootballCoachResponse,
  FootballPlanDto,
  HealthStatus,
  MatchOfferDto,
  NamedAgentStatusDto,
  ParentRegistrationPayload,
  PlayerRecordDto,
  ProgressReportDto,
  RegisterPlayerResponse,
  RejectOfferResponse,
  SubmitFeedbackResponse,
  TutorDashboardDto,
  TutorMatchResponse,
  TutorSummaryDto,
} from '../types/api';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  const rawText = await response.text();
  let body: ApiResponse<T> | null = null;
  if (rawText) {
    try {
      body = JSON.parse(rawText) as ApiResponse<T>;
    } catch {
      body = null;
    }
  }

  if (!response.ok || !body?.ok) {
    if (body && !body.ok) {
      throw new ApiClientError(body.error.message, body.error.code, response.status);
    }
    throw new ApiClientError(
      `Request failed with status ${String(response.status)}`,
      'HTTP_ERROR',
      response.status,
    );
  }

  return body.data;
}

function roleHeaders(role: 'parent' | 'tutor' | 'admin', actorId?: string): HeadersInit {
  return actorId ? { 'x-gb-role': role, 'x-gb-actor-id': actorId } : { 'x-gb-role': role };
}

export function fetchHealth(): Promise<HealthStatus> {
  return requestJson<HealthStatus>('/health');
}

export function fetchPlayers(): Promise<PlayerRecordDto[]> {
  return requestJson<PlayerRecordDto[]>('/players');
}

export function registerPlayer(
  payload: ParentRegistrationPayload,
): Promise<RegisterPlayerResponse> {
  return requestJson<RegisterPlayerResponse>('/players', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchOffers(playerId: string): Promise<MatchOfferDto[]> {
  return requestJson<MatchOfferDto[]>(`/offers?playerId=${encodeURIComponent(playerId)}`);
}

export function triggerTutorMatch(playerId: string): Promise<TutorMatchResponse> {
  return requestJson<TutorMatchResponse>('/agents/tutor-match', {
    method: 'POST',
    body: JSON.stringify({ player_id: playerId }),
  });
}

export function approveOffer(
  offerId: string,
  approvalToken: string,
): Promise<ApproveOfferResponse> {
  return requestJson<ApproveOfferResponse>(`/offers/${encodeURIComponent(offerId)}/approve`, {
    method: 'POST',
    body: JSON.stringify({ approval_token: approvalToken }),
  });
}

export function rejectOffer(
  offerId: string,
  approvalToken: string,
): Promise<RejectOfferResponse> {
  return requestJson<RejectOfferResponse>(`/offers/${encodeURIComponent(offerId)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ approval_token: approvalToken }),
  });
}

export function fetchBookings(playerId: string): Promise<BookingDto[]> {
  return requestJson<BookingDto[]>(`/bookings?playerId=${encodeURIComponent(playerId)}`);
}

export function cancelBookingById(bookingId: string): Promise<{ booking: BookingDto }> {
  return requestJson<{ booking: BookingDto }>(
    `/bookings/${encodeURIComponent(bookingId)}/cancel`,
    {
      method: 'POST',
      body: JSON.stringify({ timezone: 'UTC' }),
    },
  );
}

export function submitFeedback(
  payload: FeedbackSubmissionPayload,
): Promise<SubmitFeedbackResponse> {
  return requestJson<SubmitFeedbackResponse>('/feedback', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchProgressReports(
  playerId: string,
  parentId?: string,
): Promise<ProgressReportDto[]> {
  return requestJson<ProgressReportDto[]>(
    `/progress/${encodeURIComponent(playerId)}`,
    { headers: roleHeaders('parent', parentId) },
  );
}

export function fetchFootballPlans(
  playerId: string,
  parentId?: string,
): Promise<FootballPlanDto[]> {
  return requestJson<FootballPlanDto[]>(
    `/football/${encodeURIComponent(playerId)}`,
    { headers: roleHeaders('parent', parentId) },
  );
}

export function triggerFootballCoach(
  playerId: string,
  parentGoals?: string,
): Promise<FootballCoachResponse> {
  return requestJson<FootballCoachResponse>('/agents/football-coach', {
    method: 'POST',
    body: JSON.stringify({
      player_id: playerId,
      ...(parentGoals?.trim() ? { parent_goals: parentGoals.trim() } : {}),
    }),
  });
}

export function fetchTutors(): Promise<TutorSummaryDto[]> {
  return requestJson<TutorSummaryDto[]>('/tutors');
}

export function fetchTutorDashboard(tutorId: string): Promise<TutorDashboardDto> {
  return requestJson<TutorDashboardDto>(
    `/tutors/${encodeURIComponent(tutorId)}/dashboard`,
    { headers: roleHeaders('tutor', tutorId) },
  );
}

export function fetchAgentStatus(): Promise<{
  agents: NamedAgentStatusDto[];
  total_logs: number;
}> {
  return requestJson('/agents/status');
}

export function fetchAgentLogs(): Promise<AgentLogDto[]> {
  return requestJson<AgentLogDto[]>('/agents/logs');
}

export function runLocalConnectivityCheck(): Promise<unknown> {
  return requestJson('/agents/connectivity-test', {
    method: 'POST',
    body: JSON.stringify({ player_id: 'PLR-SYN-001', target: 'local' }),
  });
}

// ---------------------------------------------------------------------------
// Coach Assessment
// ---------------------------------------------------------------------------

import type {
  CoachPilotPlayerDto,
  CoachPlayerSummaryDto,
  CoachSubmissionDto,
} from '../types/api';

export function fetchCoachSubmissions(): Promise<CoachSubmissionDto[]> {
  return requestJson<CoachSubmissionDto[]>('/coach-assessment/submissions');
}

export function fetchCoachSummary(): Promise<CoachPlayerSummaryDto[]> {
  return requestJson<CoachPlayerSummaryDto[]>('/coach-assessment/summary');
}

export function fetchPilotPlayers(): Promise<CoachPilotPlayerDto[]> {
  return requestJson<CoachPilotPlayerDto[]>('/coach-assessment/players');
}

export function resetCoachSubmissions(): Promise<{ message: string }> {
  return requestJson<{ message: string }>('/coach-assessment/reset', { method: 'POST' });
}
