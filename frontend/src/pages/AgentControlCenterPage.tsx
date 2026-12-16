import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { InputField } from '../components/ui/FormField';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/ui/StateBlocks';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StadiumHeroBanner } from '../components/ui/StadiumHeroBanner';
import {
  SQUAD_AGENTS,
  dotClassForAgentStatus,
  findSquadMetaByKey,
  statusToneForAgent,
  type SquadAgentKey,
} from '../lib/agentTelemetry';
import {
  fetchAgentLogs,
  fetchAgentStatus,
  fetchHealth,
  fetchOffers,
  runLocalConnectivityCheck,
} from '../lib/apiClient';
import { AppLink } from '../lib/router';
import type {
  AgentLogDto,
  HealthStatus,
  NamedAgentStatusDto,
} from '../types/api';

type LogFilter = 'all' | 'SUCCESS' | 'FAILED' | 'SKIPPED_DUPLICATE';

export function AgentControlCenterPage() {
  const [selectedKey, setSelectedKey] = useState<SquadAgentKey>('profile');
  const [statusFilter, setStatusFilter] = useState<LogFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [agents, setAgents] = useState<NamedAgentStatusDto[]>([]);
  const [logs, setLogs] = useState<AgentLogDto[]>([]);
  const [pendingGateCount, setPendingGateCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runningPing, setRunningPing] = useState(false);

  const loadControlCenter = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthRes, statusRes, logsRes, offersRes] = await Promise.all([
        fetchHealth(),
        fetchAgentStatus(),
        fetchAgentLogs(),
        fetchOffers(''),
      ]);
      setHealth(healthRes);
      setAgents(statusRes.agents);
      setLogs(logsRes);
      setPendingGateCount(
        offersRes.filter((o) => o.approval_status === 'PENDING_PARENT_APPROVAL').length,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadControlCenter();
  }, [loadControlCenter]);

  const handleRunConnectivityCheck = async () => {
    setRunningPing(true);
    try {
      await runLocalConnectivityCheck();
      await loadControlCenter();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connectivity check failed');
    } finally {
      setRunningPing(false);
    }
  };

  const squadReadyCount = agents.filter((a) => a.status === 'SUCCESS').length;
  const succeededLogsCount = logs.filter((l) => l.status === 'SUCCESS').length;
  const failedLogsCount = logs.filter((l) => l.status === 'FAILED').length;
  const skippedLogsCount = logs.filter((l) => l.status === 'SKIPPED_DUPLICATE').length;

  const selectedMeta = findSquadMetaByKey(selectedKey);
  const selectedStatus = agents.find((a) => a.agent_name === selectedMeta.agentName) ?? null;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredLogs = logs.filter((log) => {
    if (statusFilter !== 'all' && log.status !== statusFilter) return false;
    if (!normalizedSearch) return true;
    return (
      log.agent_name.toLowerCase().includes(normalizedSearch) ||
      log.event_name.toLowerCase().includes(normalizedSearch) ||
      log.player_id.toLowerCase().includes(normalizedSearch) ||
      log.correlation_id.toLowerCase().includes(normalizedSearch) ||
      log.output_ref.toLowerCase().includes(normalizedSearch)
    );
  });

  return (
    <div className="flex flex-col gap-6">
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-4">
        <div className="flex flex-wrap items-center gap-2">
          {health && (
            <>
              <StatusBadge tone="pitch" label={`Gateway: ${health.status}`} />
              <StatusBadge tone="gold" label={`Adapter: ${health.dataAdapter}`} />
              <StatusBadge
                tone="neutral"
                label={health.integrations.n8nConfigured ? 'n8n Live' : 'n8n Unconfigured'}
              />
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={runningPing}
            onClick={() => {
              void handleRunConnectivityCheck();
            }}
          >
            {runningPing ? 'Running Check…' : 'Log Local Check'}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              void loadControlCenter();
            }}
          >
            Refresh Telemetry
          </Button>
        </div>
      </div>

      {loading && <LoadingState message="Loading live squad telemetry and Agent_Logs…" />}

      {error && (
        <ErrorState
          title="Backend API offline"
          message={`${error}. Ensure backend server is running on port 3001.`}
          onRetry={() => {
            void loadControlCenter();
          }}
        />
      )}

      {!loading && !error && (
        <>
          <StadiumHeroBanner
            eyebrow="GOLDEN BOOTS OPERATIONS"
            title="Starting 5 Squad Telemetry"
            description="Inspect every relay pass, parent approval gate, and squad guardrail across your live agent runbooks."
            rightSlot={
              <AppLink
                to="/control-center/pitch"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 font-label text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  stadium
                </span>
                Launch Pitch View
              </AppLink>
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
              <span className="material-symbols-outlined text-[24px] text-secondary" aria-hidden="true">
                groups
              </span>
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
              <span className="material-symbols-outlined text-[24px] text-on-surface" aria-hidden="true">
                sports_soccer
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low p-4">
              <div className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-on-surface-variant">
                  Whistle Gates
                </span>
                <span className="font-headline text-[28px] font-bold leading-9 text-primary tabular-nums">
                  {String(pendingGateCount)}
                </span>
              </div>
              <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                sports
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low p-4">
              <div className="flex flex-col gap-1">
                <span className="font-label text-xs font-semibold text-on-surface-variant">
                  Red Cards (Failed)
                </span>
                <span
                  className={`font-headline text-[28px] font-bold leading-9 tabular-nums ${
                    failedLogsCount > 0 ? 'text-error' : 'text-secondary'
                  }`}
                >
                  {String(failedLogsCount)}
                </span>
              </div>
              <span
                className={`material-symbols-outlined text-[24px] ${
                  failedLogsCount > 0 ? 'text-error' : 'text-secondary'
                }`}
                aria-hidden="true"
              >
                shield
              </span>
            </div>
          </section>

          {/* Five Named Squad Agents 5-Col Grid + Detail Strip */}
          <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-[22px] font-semibold text-on-surface">
                Five Named Squad Agents
              </h2>
              <AppLink
                to="/control-center/pitch"
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container px-4 py-1.5 font-label text-xs font-semibold text-on-secondary-container transition-colors hover:bg-surface-container-high"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  stadium
                </span>
                <span>Open Tactical Pitch View</span>
              </AppLink>
            </div>

            <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-5">
              {SQUAD_AGENTS.map((meta) => {
                const live = agents.find((a) => a.agent_name === meta.agentName);
                const status = live?.status ?? 'NEVER_RUN';
                const isSelected = selectedKey === meta.key;

                return (
                  <button
                    key={meta.key}
                    type="button"
                    onClick={() => {
                      setSelectedKey(meta.key);
                    }}
                    className={`flex h-full flex-col justify-between gap-3 rounded-xl bg-surface-container-low p-4 text-left transition-colors hover:bg-surface-container ${
                      isSelected
                        ? 'border-2 border-primary'
                        : 'border border-outline-variant'
                    }`}
                  >
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-title text-base font-semibold text-on-surface">
                          {meta.agentName}
                        </span>
                        <span
                          className={`size-2.5 shrink-0 rounded-full ${dotClassForAgentStatus(status)}`}
                          aria-label={status}
                        />
                      </div>
                      <span className="font-label text-[11px] font-medium text-secondary">
                        {meta.roleSubtitle}
                      </span>
                      <p className="truncate text-xs text-on-surface-variant" title={live?.trigger_event ?? undefined}>
                        {live?.trigger_event
                          ? `Event: ${live.trigger_event}`
                          : 'No runs recorded yet.'}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                      {live?.last_run_at
                        ? `${live.last_run_at.slice(11, 19)} UTC`
                        : status}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Agent Detail Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-secondary bg-secondary-container p-4">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                  {selectedMeta.icon}
                </span>
                <div>
                  <div className="font-title text-base font-semibold text-on-secondary-container">
                    {selectedMeta.agentName} •{' '}
                    {selectedStatus?.trigger_event ?? selectedMeta.defaultEvent}
                  </div>
                  <p className="text-xs text-on-secondary-container">
                    {selectedStatus?.error_summary
                      ? `Error: ${selectedStatus.error_summary}`
                      : selectedMeta.guardrail}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-primary tabular-nums">
                  {selectedStatus?.output_ref || 'No output ref'} •{' '}
                  {selectedStatus?.correlation_id || '—'}
                </span>
                <StatusBadge
                  tone={statusToneForAgent(selectedStatus?.status ?? 'NEVER_RUN')}
                  label={selectedStatus?.status ?? 'NEVER_RUN'}
                />
              </div>
            </div>
          </section>

          {/* Execution Logs Table */}
          <Card
            title="Agent Execution Logs"
            subtitle="Live audit records from Agent_Logs"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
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

                <div className="min-w-64 flex-1 sm:max-w-xs">
                  <search>
                    <InputField
                      label="Search logs"
                      name="agentLogSearch"
                      type="search"
                      placeholder="Agent, event, player, or correlation ID..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                      }}
                    />
                  </search>
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <EmptyState
                  title="No matching agent logs"
                  description="Run any workflow on the Parent Dashboard or click Log Local Check above to inspect live executions."
                />
              ) : (
                <div className="gb-table-wrapper">
                  <table className="gb-table">
                    <caption className="sr-only">Agent execution logs</caption>
                    <thead>
                      <tr>
                        <th scope="col">Agent</th>
                        <th scope="col">Event</th>
                        <th scope="col">Player</th>
                        <th scope="col">Correlation ID</th>
                        <th scope="col">Status</th>
                        <th scope="col">Output Ref / Error</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLogs.map((row) => (
                        <tr key={row.execution_id} className="hover:bg-surface-container">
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
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
