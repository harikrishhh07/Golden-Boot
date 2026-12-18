import type { NamedAgentStatusDto } from '../types/api';

export type SquadAgentKey = 'profile' | 'tutor' | 'assistant' | 'progress' | 'coach' | 'coach-agent' | 'performance';

export interface SquadAgentMetadata {
  key: SquadAgentKey;
  agentName: NamedAgentStatusDto['agent_name'];
  formationNumber: string;
  roleSubtitle: string;
  icon: string;
  guardrail: string;
  defaultEvent: string;
}

export const SQUAD_AGENTS: readonly SquadAgentMetadata[] = [
  {
    key: 'profile',
    agentName: 'Profile Agent',
    formationNumber: '1',
    roleSubtitle: 'Goalkeeper • Kickoff',
    icon: 'badge',
    guardrail: 'Guardrail: Never books tutors, invents missing facts, or contacts the child.',
    defaultEvent: 'PLAYER_PROFILE_CREATED',
  },
  {
    key: 'tutor',
    agentName: 'Tutor Match Agent',
    formationNumber: '2',
    roleSubtitle: 'Playmaker • Whistle Gate',
    icon: 'school',
    guardrail: 'Guardrail: Cannot confirm a booking before verified parent approval.',
    defaultEvent: 'TUTOR_OFFER_CREATED',
  },
  {
    key: 'assistant',
    agentName: 'Class Assistant',
    formationNumber: '3',
    roleSubtitle: 'Winger • 24h & 1h Alerts',
    icon: 'event_available',
    guardrail: 'Guardrail: Activates only after confirmed booking; routes tutor emails via parent.',
    defaultEvent: 'BOOKING_CONFIRMED',
  },
  {
    key: 'progress',
    agentName: 'Progress Agent',
    formationNumber: '4',
    roleSubtitle: 'Striker • Match Report',
    icon: 'emoji_events',
    guardrail: 'Guardrail: Never fabricates scores, percentages, or unrecorded attendance.',
    defaultEvent: 'PROGRESS_REPORT_CREATED',
  },
  {
    key: 'coach',
    agentName: 'Football Coach',
    formationNumber: '5',
    roleSubtitle: 'Midfield • Safe Drills',
    icon: 'sports_soccer',
    guardrail: 'Guardrail: General education only—escalates any pain or injury to parent and doctor.',
    defaultEvent: 'FOOTBALL_PLAN_CREATED',
  },
  {
    key: 'coach-agent',
    agentName: 'Coach Agent',
    formationNumber: '6',
    roleSubtitle: 'Academy • Class End Trigger',
    icon: 'sports',
    guardrail: 'Guardrail: Sends email only after class end time; duplicate trigger is blocked by idempotency key.',
    defaultEvent: 'COACH_EMAIL_SENT',
  },
  {
    key: 'performance',
    agentName: 'Performance Agent',
    formationNumber: '7',
    roleSubtitle: 'Academy • Player Records',
    icon: 'monitoring',
    guardrail: 'Guardrail: Updates records only from validated form submissions; tampered player IDs are rejected.',
    defaultEvent: 'PERFORMANCE_REPORT_CREATED',
  },
];

export const PITCH_RELAY_ORDER: readonly SquadAgentKey[] = [
  'profile',
  'tutor',
  'coach',
  'assistant',
  'progress',
];

const DEFAULT_SQUAD_META: SquadAgentMetadata = {
  key: 'profile',
  agentName: 'Profile Agent',
  formationNumber: '1',
  roleSubtitle: 'Goalkeeper • Kickoff',
  icon: 'badge',
  guardrail: 'Guardrail: Never books tutors, invents missing facts, or contacts the child.',
  defaultEvent: 'PLAYER_PROFILE_CREATED',
};

export function findSquadMetaByKey(key: SquadAgentKey): SquadAgentMetadata {
  return SQUAD_AGENTS.find((a) => a.key === key) ?? DEFAULT_SQUAD_META;
}

export function findSquadMetaByAgentName(name: string): SquadAgentMetadata {
  return SQUAD_AGENTS.find((a) => a.agentName === name) ?? DEFAULT_SQUAD_META;
}

export function statusToneForAgent(
  status: NamedAgentStatusDto['status'],
): 'pitch' | 'danger' | 'gold' | 'neutral' {
  switch (status) {
    case 'SUCCESS':
      return 'pitch';
    case 'FAILED':
      return 'danger';
    case 'SKIPPED_DUPLICATE':
      return 'gold';
    default:
      return 'neutral';
  }
}

export function dotClassForAgentStatus(status: NamedAgentStatusDto['status']): string {
  switch (status) {
    case 'SUCCESS':
      return 'bg-success';
    case 'FAILED':
      return 'bg-error';
    case 'SKIPPED_DUPLICATE':
      return 'bg-warning';
    default:
      return 'bg-outline';
  }
}
