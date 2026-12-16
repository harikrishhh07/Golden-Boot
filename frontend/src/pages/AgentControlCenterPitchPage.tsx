import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/ui/StateBlocks';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StadiumHeroBanner } from '../components/ui/StadiumHeroBanner';
import {
  PITCH_RELAY_ORDER,
  dotClassForAgentStatus,
  findSquadMetaByAgentName,
  findSquadMetaByKey,
  statusToneForAgent,
  type SquadAgentKey,
} from '../lib/agentTelemetry';
import {
  fetchAgentLogs,
  fetchAgentStatus,
  fetchOffers,
} from '../lib/apiClient';
import { AppLink } from '../lib/router';
import type {
  AgentLogDto,
  NamedAgentStatusDto,
} from '../types/api';

type LogFilter = 'all' | 'SUCCESS' | 'FAILED' | 'SKIPPED_DUPLICATE';

export function AgentControlCenterPitchPage() {
  const [selectedKey, setSelectedKey] = useState<SquadAgentKey>('profile');
  const [statusFilter, setStatusFilter] = useState<LogFilter>('all');
  const [agents, setAgents] = useState<NamedAgentStatusDto[]>([]);
  const [logs, setLogs] = useState<AgentLogDto[]>([]);
  const [pendingGateCount, setPendingGateCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPitchTelemetry = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statusRes, logsRes, offersRes] = await Promise.all([
        fetchAgentStatus(),
        fetchAgentLogs(),
        fetchOffers(''),
      ]);
      setAgents(statusRes.agents);
      setLogs(logsRes);
      setPendingGateCount(
        offersRes.filter((o) => o.approval_status === 'PENDING_PARENT_APPROVAL').length,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pitch telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPitchTelemetry();
  }, [loadPitchTelemetry]);

  const squadReadyCount = agents.filter((a) => a.status === 'SUCCESS').length;
  const succeededLogsCount = logs.filter((l) => l.status === 'SUCCESS').length;
  const failedLogsCount = logs.filter((l) => l.status === 'FAILED').length;
  const skippedLogsCount = logs.filter((l) => l.status === 'SKIPPED_DUPLICATE').length;

  const selectedMeta = findSquadMetaByKey(selectedKey);
  const selectedStatus = agents.find((a) => a.agent_name === selectedMeta.agentName) ?? null;

  const handleNextRelayPass = () => {
    const idx = PITCH_RELAY_ORDER.indexOf(selectedKey);
    const nextIdx = (idx + 1) % PITCH_RELAY_ORDER.length;
    const nextKey = PITCH_RELAY_ORDER[nextIdx];
    if (nextKey) {
      setSelectedKey(nextKey);
    }
  };

  const renderPitchNode = (key: SquadAgentKey, wrapperClass = '') => {
    const meta = findSquadMetaByKey(key);
    const live = agents.find((a) => a.agent_name === meta.agentName);
    const status = live?.status ?? 'NEVER_RUN';
    const isSelected = selectedKey === key;

    const iconCircleClass =
      key === 'profile'
        ? 'bg-primary text-on-primary'
        : key === 'tutor' && pendingGateCount > 0
          ? 'bg-warning-container text-on-warning-container'
          : 'bg-surface-container-high text-secondary';

    return (
      <button
        key={key}
        type="button"
        onClick={() => {
          setSelectedKey(key);
        }}
        className={`flex items-center gap-3 rounded-xl bg-surface-container p-3.5 text-left transition-colors hover:bg-surface-container-high ${
          isSelected ? 'border-2 border-primary' : 'border border-outline-variant'
        } ${wrapperClass}`}
      >
        <div
          className={`flex size-11 shrink-0 items-center justify-center rounded-full ${iconCircleClass}`}
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {meta.icon}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-title text-sm font-semibold text-on-surface">
              {meta.formationNumber}. {meta.agentName}
            </span>
            <span
              className={`size-2.5 shrink-0 rounded-full ${dotClassForAgentStatus(status)}`}
              aria-label={status}
            />
          </div>
          <div className="font-label text-[11px] font-medium text-secondary">
            {meta.roleSubtitle}
          </div>
        </div>
      </button>
    );
  };

  const filteredLogs = logs.filter((row) => statusFilter === 'all' || row.status === statusFilter);

  return (
    <div className="flex flex-col gap-6">
      {loading && <LoadingState message="Loading Matchday Agent Pitch…" />}

      {error && (
        <ErrorState
          title="Unable to load pitch telemetry"
          message={error}
          onRetry={() => {
            void loadPitchTelemetry();
          }}
        />
      )}

      {!loading && !error && (
        <>
          <StadiumHeroBanner
            eyebrow="INTERACTIVE TACTICAL BOARD"
            title="Matchday Agent Pitch"
            description="Tap any player node on the turf or press Next Relay Pass to watch how the five agents coordinate this week."
            rightSlot={
              <span className="inline-flex items-center gap-2 rounded-lg bg-secondary-container px-4 py-2 font-label text-sm font-semibold text-on-secondary-container">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  sports_soccer
                </span>
                Formation 1-2-2
              </span>
            }
          />

          {/* Stadium Scoreboard KPI Row */}
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low p-4">
              <div className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-on-surface-variant">
                  Squad Ready
                </span>
                <span className="font-headline text-[28px] font-bold leading-9 text-secondary tabular-nums">
                  {String(squadReadyCount)} / 5
                </span>
              </div>
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  groups
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low p-4">
              <div className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-on-surface-variant">
                  Passes Completed
                </span>
                <span className="font-headline text-[28px] font-bold leading-9 text-on-surface tabular-nums">
                  {String(succeededLogsCount)}
                </span>
              </div>
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-container-high text-on-surface">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  sports_soccer
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low p-4">
              <div className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-on-surface-variant">
                  Parent Whistle Gate
                </span>
                <span className="font-headline text-[28px] font-bold leading-9 text-primary tabular-nums">
                  {String(pendingGateCount)}
                </span>
              </div>
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warning-container text-on-warning-container">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  sports
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low p-4">
              <div className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-on-surface-variant">
                  Red Cards
                </span>
                <span
                  className={`font-headline text-[28px] font-bold leading-9 tabular-nums ${
                    failedLogsCount > 0 ? 'text-error' : 'text-secondary'
                  }`}
                >
                  {String(failedLogsCount)}
                </span>
              </div>
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  shield
                </span>
              </div>
            </div>
          </section>

          {/* Tactical Pitch + Live Handoff Inspector */}
          <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Tactical Pitch Board (8 cols) */}
            <div className="flex flex-col gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-[22px] font-semibold text-on-surface">
                    Starting 5 Agent Formation
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    {selectedStatus?.player_id
                      ? `Latest Player: ${selectedStatus.player_id} • Correlation: ${selectedStatus.correlation_id ?? '—'}`
                      : 'Click any formation node or step through the relay pass'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <AppLink
                    to="/control-center"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container px-3 py-2 font-label text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                  >
                    <span>Standard View</span>
                  </AppLink>
                  <Button variant="primary" onClick={handleNextRelayPass}>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      play_arrow
                    </span>
                    <span>Next Relay Pass</span>
                  </Button>
                </div>
              </div>

              {/* Football Pitch Surface */}
              <div className="relative flex flex-col gap-6 overflow-hidden rounded-xl border-2 border-secondary bg-secondary-container p-6">
                {/* Pitch Markings */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <div className="w-full border-t border-secondary opacity-40" />
                  <div className="absolute size-32 rounded-full border border-secondary opacity-40" />
                  <div className="absolute top-0 left-1/2 h-12 w-48 -translate-x-1/2 rounded-b border-x border-b border-secondary opacity-40" />
                  <div className="absolute bottom-0 left-1/2 h-12 w-48 -translate-x-1/2 rounded-t border-x border-t border-secondary opacity-40" />
                </div>

                {/* Row 1: Goalkeeper (Profile Agent) */}
                <div className="relative z-10 flex justify-center">
                  {renderPitchNode('profile', 'w-full max-w-xs')}
                </div>

                {/* Row 2: Midfielders (Tutor Match Agent & Football Coach) */}
                <div className="relative z-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {renderPitchNode('tutor')}
                  {renderPitchNode('coach')}
                </div>

                {/* Row 3: Strikers (Class Assistant & Progress Agent) */}
                <div className="relative z-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {renderPitchNode('assistant')}
                  {renderPitchNode('progress')}
                </div>
              </div>
            </div>

            {/* Live Handoff Inspector (4 cols) */}
            <article className="flex h-full flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-4">
              <div className="flex flex-col gap-4">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-label text-[11px] font-medium text-primary">
                      SQUAD SCOUTING CARD
                    </span>
                    <h2 className="font-headline text-[22px] font-semibold text-on-surface">
                      {selectedMeta.agentName}
                    </h2>
                  </div>
                  <StatusBadge
                    tone={statusToneForAgent(selectedStatus?.status ?? 'NEVER_RUN')}
                    label={selectedStatus?.status ?? 'NEVER_RUN'}
                  />
                </header>

                <div className="flex flex-col gap-1 rounded-lg border border-outline-variant bg-surface-container p-4">
                  <div className="font-label text-[11px] font-medium text-outline">
                    Latest Event
                  </div>
                  <div className="font-mono text-sm font-medium text-primary">
                    {selectedStatus?.trigger_event ?? selectedMeta.defaultEvent}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="font-label text-xs font-semibold text-on-surface">
                    Execution Summary
                  </div>
                  <p className="text-sm leading-relaxed text-on-surface-variant">
                    {selectedStatus?.error_summary
                      ? `Error encountered: ${selectedStatus.error_summary}`
                      : selectedStatus?.output_ref
                        ? `Processed for player ${selectedStatus.player_id ?? '—'} with correlation ${selectedStatus.correlation_id ?? '—'}.`
                        : 'Waiting for first workflow trigger on the Parent Dashboard.'}
                  </p>
                </div>

                <div className="flex items-start gap-2 rounded-lg border border-outline-variant bg-surface-container-highest p-3">
                  <span
                    className="material-symbols-outlined shrink-0 text-[18px] text-secondary"
                    aria-hidden="true"
                  >
                    verified_user
                  </span>
                  <p className="text-xs text-on-surface-variant">{selectedMeta.guardrail}</p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-outline-variant pt-3 text-xs">
                <span className="font-label text-outline">Output Ref</span>
                <span className="truncate font-mono text-on-surface tabular-nums">
                  {selectedStatus?.output_ref || '—'}{' '}
                  {selectedStatus?.last_run_at
                    ? `• ${selectedStatus.last_run_at.slice(11, 19)} UTC`
                    : ''}
                </span>
              </div>
            </article>
          </section>

          {/* Interactive Matchday Pass Logs */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-headline text-[22px] font-semibold text-on-surface">
                Matchday Pass Logs
              </h2>
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter pass logs">
                {(
                  [
                    ['all', `All (${String(logs.length)})`],
                    ['SUCCESS', `Succeeded (${String(succeededLogsCount)})`],
                    ['FAILED', `Failed (${String(failedLogsCount)})`],
                    ['SKIPPED_DUPLICATE', `Duplicate Skipped (${String(skippedLogsCount)})`],
                  ] as const
                ).map(([filterKey, label]) => (
                  <button
                    key={filterKey}
                    type="button"
                    onClick={() => {
                      setStatusFilter(filterKey);
                    }}
                    className={`inline-flex items-center rounded-full px-3.5 py-1 font-label text-xs font-semibold transition-colors ${
                      statusFilter === filterKey
                        ? 'bg-primary text-on-primary'
                        : 'border border-outline-variant bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLogs.length === 0 ? (
              <EmptyState
                title="No pass logs yet"
                description="Trigger any agent from the Parent Dashboard to watch live relay passes populate here."
              />
            ) : (
              <div className="gb-table-wrapper">
                <table className="gb-table">
                  <caption className="sr-only">Matchday pass execution logs</caption>
                  <thead>
                    <tr>
                      <th scope="col">Squad Agent</th>
                      <th scope="col">Event</th>
                      <th scope="col">Player</th>
                      <th scope="col">Correlation ID</th>
                      <th scope="col">Status</th>
                      <th scope="col">Output Ref</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((row) => {
                      const meta = findSquadMetaByAgentName(row.agent_name);
                      return (
                        <tr
                          key={row.execution_id}
                          tabIndex={0}
                          onClick={() => {
                            setSelectedKey(meta.key);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedKey(meta.key);
                            }
                          }}
                          className="cursor-pointer hover:bg-surface-container"
                        >
                          <th scope="row">{row.agent_name}</th>
                          <td data-label="Event" className="font-mono text-xs text-on-surface-variant">
                            {row.event_name}
                          </td>
                          <td data-label="Player" className="font-mono text-xs">
                            {row.player_id}
                          </td>
                          <td data-label="Correlation ID" className="font-mono text-xs text-on-surface-variant">
                            {row.correlation_id}
                          </td>
                          <td data-label="Status">
                            <StatusBadge
                              tone={statusToneForAgent(row.status)}
                              label={row.status}
                            />
                          </td>
                          <td data-label="Output Ref" className="font-mono text-xs text-primary">
                            {row.error_summary || row.output_ref || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
