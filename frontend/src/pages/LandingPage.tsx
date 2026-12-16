import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/StatusBadge';
import { SyntheticBanner } from '../components/ui/StateBlocks';
import { useRouter } from '../lib/routerContext';

interface AgentCardInfo {
  step: string;
  roleLabel: string;
  name: string;
  event: string;
  summary: string;
  icon: string;
}

const AGENT_PIPELINE: readonly AgentCardInfo[] = [
  {
    step: '01',
    roleLabel: 'Goalkeeper • Kickoff',
    name: 'Profile Agent',
    event: 'PLAYER_PROFILE_CREATED',
    summary: 'Validates parent consent, normalizes football slots, and summarizes academic needs.',
    icon: 'badge',
  },
  {
    step: '02',
    roleLabel: 'Playmaker • Whistle Gate',
    name: 'Tutor Match Agent',
    event: 'TUTOR_OFFER_CREATED',
    summary: 'Deterministically filters conflicts & ranks eligible tutors before proposing a trial.',
    icon: 'school',
  },
  {
    step: '03',
    roleLabel: 'Winger • Alerts',
    name: 'Class Assistant',
    event: 'BOOKING_CONFIRMED',
    summary: 'Runs only after parent approval; schedules 24h/1h reminders and feedback links.',
    icon: 'event_available',
  },
  {
    step: '04',
    roleLabel: 'Striker • Report',
    name: 'Progress Agent',
    event: 'PROGRESS_REPORT_CREATED',
    summary: 'Separates measured session facts from subjective comments into evidence reports.',
    icon: 'emoji_events',
  },
  {
    step: '05',
    roleLabel: 'Midfield • Safe Drills',
    name: 'Football Coach',
    event: 'FOOTBALL_PLAN_CREATED',
    summary: 'Generates age-appropriate drills, hydration tips, and rest guidance without overload.',
    icon: 'sports_soccer',
  },
];

const SAFETY_PILLARS: readonly string[] = [
  'Parent-in-charge: documented consent required before any agent runs.',
  'Deterministic approval gate: no tutor booking is confirmed without parent approval.',
  'Parent-mediated communication: tutors never receive child private contact details.',
  'General football education only: pain or injury escalates to parent & qualified doctor.',
];

export function LandingPage() {
  const { navigate } = useRouter();

  return (
    <div className="space-y-6">
      <SyntheticBanner label="Golden Boots Pitch Edition — Connected live prototype with five coordinated agents." />

      <section className="rounded-xl border border-outline-variant bg-surface-container-low p-6 sm:p-8">
        <div className="max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="gold" label="Grades 6–12 Student Athletes" />
            <StatusBadge tone="pitch" label="Five-Agent Squad" />
          </div>
          <h2 className="font-headline text-2xl font-bold tracking-tight text-on-surface sm:text-4xl">
            Support the player and the student — with parents in full control.
          </h2>
          <p className="text-sm leading-relaxed text-on-surface-variant sm:text-base">
            Golden Boots coordinates academic tutoring, class reminders, evidence-based progress
            reports, and weekly football guidance around your child&apos;s training schedule—using
            deterministic rules for safety and bookings, and AI strictly for clear summaries.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              variant="primary"
              onClick={() => {
                navigate('/parent');
              }}
            >
              Open Parent Matchday Hub
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                navigate('/tutor');
              }}
            >
              Coach &amp; Tutor Dugout
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                navigate('/control-center/pitch');
              }}
            >
              Matchday Agent Pitch
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                navigate('/control-center');
              }}
            >
              Agent Control Center
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="pipeline-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="pipeline-heading" className="font-headline text-lg font-semibold text-on-surface">
            Starting 5 Squad Agents &amp; Event Handoffs
          </h2>
          <span className="text-xs text-on-surface-variant">
            Structured payloads with player &amp; correlation IDs
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AGENT_PIPELINE.map((agent) => (
            <Card
              key={agent.name}
              title={`${agent.step}. ${agent.name}`}
              subtitle={agent.roleLabel}
              action={<StatusBadge tone="neutral" label={agent.event} />}
            >
              <p className="text-sm leading-relaxed text-on-surface-variant">{agent.summary}</p>
            </Card>
          ))}
        </div>
      </section>

      <Card
        title="Child Safety &amp; Deterministic Guardrails"
        subtitle="Built into workflow contracts, data collection, and role authorization"
        action={<StatusBadge tone="pitch" label="System Requirement" />}
      >
        <ul className="grid gap-3 sm:grid-cols-2">
          {SAFETY_PILLARS.map((pillar) => (
            <li
              key={pillar}
              className="flex items-start gap-2.5 rounded-lg border border-outline-variant bg-surface-container p-3 text-sm text-on-surface"
            >
              <span
                className="material-symbols-outlined mt-0.5 text-[16px] text-secondary"
                aria-hidden="true"
              >
                verified_user
              </span>
              <span>{pillar}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
