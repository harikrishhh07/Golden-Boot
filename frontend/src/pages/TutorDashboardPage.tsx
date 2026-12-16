import { useCallback, useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { SelectField } from '../components/ui/FormField';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/ui/StateBlocks';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StadiumHeroBanner } from '../components/ui/StadiumHeroBanner';
import {
  fetchTutorDashboard,
  fetchTutors,
} from '../lib/apiClient';
import type {
  TutorAssignmentDto,
  TutorDashboardDto,
  TutorSummaryDto,
} from '../types/api';

export function TutorDashboardPage() {
  const [tutors, setTutors] = useState<TutorSummaryDto[]>([]);
  const [selectedTutorId, setSelectedTutorId] = useState<string>('');
  const [dashboard, setDashboard] = useState<TutorDashboardDto | null>(null);
  const [selectedAssignment, setSelectedAssignment] = useState<TutorAssignmentDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTutorData = useCallback(
    async (tutorIdOverride?: string) => {
      setLoading(true);
      setError(null);
      try {
        const activeTutors = await fetchTutors();
        setTutors(activeTutors);

        const targetId = tutorIdOverride ?? (selectedTutorId || activeTutors[0]?.tutor_id || '');
        if (!targetId) {
          setSelectedTutorId('');
          setDashboard(null);
          setSelectedAssignment(null);
          return;
        }

        setSelectedTutorId(targetId);
        const data = await fetchTutorDashboard(targetId);
        setDashboard(data);
        setSelectedAssignment(data.assignments[0] ?? null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load tutor dashboard');
      } finally {
        setLoading(false);
      }
    },
    [selectedTutorId],
  );

  useEffect(() => {
    void loadTutorData();
  }, [loadTutorData]);

  const uniqueStudentCount = dashboard
    ? new Set(dashboard.assignments.map((a) => a.player_id)).size
    : 0;
  const nextAssignment =
    dashboard?.assignments.find(
      (a) => a.booking_status === 'CONFIRMED' || a.booking_status === 'RESCHEDULED',
    ) ?? dashboard?.assignments[0];

  const activeBriefAssignment = selectedAssignment ?? dashboard?.assignments[0] ?? null;
  const activeBriefReport = activeBriefAssignment
    ? dashboard?.authorized_reports.find(
        (r) => r.player_id === activeBriefAssignment.player_id,
      ) ?? null
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Top Toolbar: Tutor Account Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-4">
        <div className="flex flex-wrap items-end gap-3">
          {tutors.length > 0 && (
            <div className="min-w-64">
              <SelectField
                label="Tutor Dugout Account"
                name="selectedTutorId"
                value={selectedTutorId}
                onChange={(e) => {
                  void loadTutorData(e.target.value);
                }}
                options={tutors.map((t) => ({
                  value: t.tutor_id,
                  label: `${t.tutor_display_name} (${t.tutor_id})`,
                }))}
              />
            </div>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              void loadTutorData(selectedTutorId);
            }}
          >
            Refresh Dugout
          </Button>
        </div>

        <StatusBadge tone="pitch" label="Server-Side Tutor Scope Enforced" />
      </div>

      {loading && <LoadingState message="Loading Coach & Tutor Dugout…" />}

      {error && (
        <ErrorState
          title="Unable to load tutor workspace"
          message={error}
          onRetry={() => {
            void loadTutorData(selectedTutorId);
          }}
        />
      )}

      {!loading && !error && !dashboard && (
        <EmptyState
          title="No active tutors loaded"
          description="Seed synthetic tutors (`npm run seed`) to populate tutor accounts."
        />
      )}

      {!loading && !error && dashboard && (
        <>
          <StadiumHeroBanner
            eyebrow="COACH & TUTOR DUGOUT"
            title={`Ready for Kickoff, ${dashboard.tutor.tutor_display_name}`}
            description={`You have ${String(uniqueStudentCount)} assigned ${uniqueStudentCount === 1 ? 'player' : 'players'} and ${String(dashboard.assignments.length)} parent-approved ${dashboard.assignments.length === 1 ? 'session' : 'sessions'} on your active matchday roster.`}
            rightSlot={
              <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container px-4 py-2 font-label text-sm font-semibold text-on-secondary-container">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  verified_user
                </span>
                Parent-Mediated Active
              </span>
            }
          />

          {/* Privacy Notice + Squad Metrics Row */}
          <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
            <div className="flex items-center gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-6">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  lock
                </span>
              </div>
              <div>
                <div className="font-title text-base font-semibold text-on-surface">
                  Parent-Mediated Dugout Access
                </div>
                <p className="text-xs text-on-surface-variant">
                  Only assigned players, confirmed slots, and parent-authorized summaries are visible.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-3">
              <div>
                <div className="font-label text-[11px] font-medium text-outline">
                  Assigned Squad
                </div>
                <div className="font-headline text-[22px] font-semibold text-secondary tabular-nums">
                  {String(uniqueStudentCount)} {uniqueStudentCount === 1 ? 'Player' : 'Players'}
                </div>
              </div>
              <span className="material-symbols-outlined text-[24px] text-secondary" aria-hidden="true">
                groups
              </span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-low p-4 lg:col-span-3">
              <div>
                <div className="font-label text-[11px] font-medium text-outline">Next Session</div>
                <div className="font-mono text-sm font-medium text-primary tabular-nums">
                  {nextAssignment
                    ? nextAssignment.start_at.slice(5, 16).replace('T', ' ')
                    : 'None queued'}
                </div>
              </div>
              <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                sports_soccer
              </span>
            </div>
          </section>

          {/* Assigned Bookings Table (8 cols) + Authorized Player Brief (4 cols) */}
          <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <div className="flex flex-col gap-3 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-[22px] font-semibold text-on-surface">
                  Assigned Matchday Classes — {dashboard.tutor.tutor_display_name}
                </h2>
                <span className="font-label text-xs font-semibold text-on-surface-variant">
                  Click a player row to inspect brief
                </span>
              </div>

              {dashboard.assignments.length === 0 ? (
                <EmptyState
                  title="No confirmed or completed classes assigned"
                  description="Assigned classes appear here only after a parent approves a Tutor Match offer."
                />
              ) : (
                <div className="gb-table-wrapper">
                  <table className="gb-table">
                    <caption className="sr-only">Assigned tutoring classes</caption>
                    <thead>
                      <tr>
                        <th scope="col">Player</th>
                        <th scope="col">Subject</th>
                        <th scope="col">Schedule (UTC)</th>
                        <th scope="col">Comms Scope</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.assignments.map((row) => {
                        const isSelected = activeBriefAssignment?.booking_id === row.booking_id;
                        return (
                          <tr
                            key={row.booking_id}
                            tabIndex={0}
                            onClick={() => {
                              setSelectedAssignment(row);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedAssignment(row);
                              }
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-surface-container-high'
                                : 'hover:bg-surface-container'
                            }`}
                          >
                            <th scope="row">
                              <div
                                className={
                                  isSelected ? 'text-primary' : 'text-on-surface'
                                }
                              >
                                {row.player_first_name}
                                {row.player_grade ? ` (Grade ${String(row.player_grade)})` : ''}
                              </div>
                              <div className="font-mono text-[11px] font-normal text-on-surface-variant">
                                {row.booking_id}
                              </div>
                            </th>
                            <td data-label="Subject">{row.subject}</td>
                            <td data-label="Schedule" className="font-mono text-xs text-primary">
                              {row.start_at.slice(0, 16).replace('T', ' ')}
                            </td>
                            <td data-label="Comms Scope" className="text-xs text-on-surface-variant">
                              {row.communication_scope}
                            </td>
                            <td data-label="Status">
                              <StatusBadge
                                tone={
                                  row.booking_status === 'CONFIRMED' ||
                                  row.booking_status === 'RESCHEDULED'
                                    ? 'pitch'
                                    : 'neutral'
                                }
                                label={row.booking_status}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Interactive Authorized Player Brief (4 cols) */}
            <article className="flex h-full flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-4">
              <div className="flex flex-col gap-4">
                <header>
                  <span className="font-label text-[11px] font-medium text-primary">
                    AUTHORIZED PLAYER BRIEF
                  </span>
                  <h2 className="mt-0.5 font-title text-lg font-semibold text-on-surface">
                    {activeBriefAssignment
                      ? `${activeBriefAssignment.player_first_name} (${activeBriefAssignment.player_id})`
                      : 'No student selected'}
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    {activeBriefReport
                      ? `From Progress Report ${activeBriefReport.report_id}`
                      : 'No authorized progress report yet'}
                  </p>
                </header>

                {activeBriefReport ? (
                  <>
                    <div className="flex flex-col gap-1 rounded-lg border border-secondary bg-secondary-container p-4">
                      <div className="font-label text-[11px] font-medium text-primary">
                        Next Matchday Study Focus
                      </div>
                      <p className="text-sm text-on-secondary-container">
                        {activeBriefReport.next_steps.join(' • ')}
                      </p>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-on-surface-variant">Evidence Window</span>
                        <span className="font-mono text-secondary">
                          {activeBriefReport.evidence_window}
                        </span>
                      </div>
                      <div className="text-on-surface-variant">
                        <strong className="text-on-surface">Strengths:</strong>{' '}
                        {activeBriefReport.strengths.join('; ')}
                      </div>
                    </div>
                  </>
                ) : (
                  <EmptyState
                    title="No report yet"
                    description="Once a parent submits post-class feedback for this student, the authorized summary appears here."
                  />
                )}
              </div>

              <div className="flex items-center justify-between border-t border-outline-variant pt-3 text-xs">
                <span className="text-on-surface-variant">Parent copied on all summaries</span>
                <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
                  verified
                </span>
              </div>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
