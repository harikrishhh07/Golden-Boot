import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { Button } from '../components/ui/Button';
import {
  CheckboxField,
  InputField,
  SelectField,
  TextareaField,
} from '../components/ui/FormField';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../components/ui/StateBlocks';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StadiumHeroBanner } from '../components/ui/StadiumHeroBanner';
import {
  ApiClientError,
  approveOffer,
  cancelBookingById,
  fetchBookings,
  fetchFootballPlans,
  fetchOffers,
  fetchPlayers,
  fetchProgressReports,
  registerPlayer,
  rejectOffer,
  submitFeedback,
  triggerFootballCoach,
  triggerTutorMatch,
} from '../lib/apiClient';
import type {
  BookingDto,
  FootballPlanDto,
  MatchOfferDto,
  PlayerRecordDto,
  ProgressReportDto,
  RegisterPlayerResponse,
  SubmitFeedbackResponse,
} from '../types/api';

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
type Weekday = (typeof WEEKDAYS)[number];

const JS_DAY_TO_WEEKDAY: Record<number, Weekday> = {
  0: 'SUN',
  1: 'MON',
  2: 'TUE',
  3: 'WED',
  4: 'THU',
  5: 'FRI',
  6: 'SAT',
};

function isoToWeekday(iso: string): Weekday | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return JS_DAY_TO_WEEKDAY[d.getUTCDay()] ?? null;
}

export function ParentDashboardPage() {
  const [players, setPlayers] = useState<PlayerRecordDto[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [offers, setOffers] = useState<MatchOfferDto[]>([]);
  const [bookings, setBookings] = useState<BookingDto[]>([]);
  const [reports, setReports] = useState<ProgressReportDto[]>([]);
  const [plans, setPlans] = useState<FootballPlanDto[]>([]);

  // Interactive Stitch Pitch Edition UI states
  const [selectedDay, setSelectedDay] = useState<Weekday | null>(null);
  const [completedDrills, setCompletedDrills] = useState<Record<string, boolean>>({});
  const [showRegisterForm, setShowRegisterForm] = useState(false);
  const [showFeedbackForm, setShowFeedbackForm] = useState(false);

  // Registration & Profile Agent state
  const [parentName, setParentName] = useState('Maya Vance (Synthetic)');
  const [parentEmail, setParentEmail] = useState('maya.demo@example.test');
  const [playerFirstName, setPlayerFirstName] = useState('Leo');
  const [grade, setGrade] = useState('8');
  const [footballLevel, setFootballLevel] = useState('Club Intermediate');
  const [trainingSlots, setTrainingSlots] = useState('Tue 17:30-19:00, Thu 17:30-19:00');
  const [weakSubjects, setWeakSubjects] = useState('Algebra, Physics');
  const [strongSubjects, setStrongSubjects] = useState('English, History');
  const [consentChecked, setConsentChecked] = useState(true);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [lastProfileResult, setLastProfileResult] = useState<RegisterPlayerResponse | null>(null);

  // Tutor Match & Approval Gate state
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalNotice, setApprovalNotice] = useState<string | null>(null);

  // Feedback & Progress Agent state
  const [feedbackBookingId, setFeedbackBookingId] = useState('');
  const [attended, setAttended] = useState(true);
  const [understandingRating, setUnderstandingRating] = useState('4');
  const [tutorRating, setTutorRating] = useState('5');
  const [homeworkStatus, setHomeworkStatus] = useState<
    'COMPLETED' | 'PARTIAL' | 'PENDING' | 'NOT_ASSIGNED'
  >('COMPLETED');
  const [parentComment, setParentComment] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [lastFeedbackResult, setLastFeedbackResult] = useState<SubmitFeedbackResponse | null>(null);

  // Football Coach state
  const [footballGoals, setFootballGoals] = useState('First-touch scanning and hydration.');
  const [footballLoading, setFootballLoading] = useState(false);
  const [footballError, setFootballError] = useState<string | null>(null);
  const [footballNotice, setFootballNotice] = useState<string | null>(null);

  const selectedPlayer = players.find((p) => p.player_id === selectedPlayerId) ?? null;

  const loadPlayerWorkspace = useCallback(async (player: PlayerRecordDto) => {
    const [playerOffers, playerBookings, playerReports, playerPlans] = await Promise.all([
      fetchOffers(player.player_id),
      fetchBookings(player.player_id),
      fetchProgressReports(player.player_id, player.parent_id),
      fetchFootballPlans(player.player_id, player.parent_id),
    ]);
    setOffers(playerOffers);
    setBookings(playerBookings);
    setReports(playerReports);
    setPlans(playerPlans);

    const firstConfirmed = playerBookings.find(
      (b) => b.booking_status === 'CONFIRMED' || b.booking_status === 'RESCHEDULED',
    );
    if (firstConfirmed) {
      setFeedbackBookingId(firstConfirmed.booking_id);
    } else if (playerBookings[0]) {
      setFeedbackBookingId(playerBookings[0].booking_id);
    } else {
      setFeedbackBookingId('');
    }
  }, []);

  const refreshAll = useCallback(
    async (preferredPlayerId?: string) => {
      setLoadingList(true);
      setLoadError(null);
      try {
        const list = await fetchPlayers();
        setPlayers(list);

        const targetId = preferredPlayerId ?? selectedPlayerId;
        const target = list.find((p) => p.player_id === targetId) ?? list[0] ?? null;

        if (target) {
          setSelectedPlayerId(target.player_id);
          await loadPlayerWorkspace(target);
        } else {
          setSelectedPlayerId('');
          setOffers([]);
          setBookings([]);
          setReports([]);
          setPlans([]);
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load parent workspace');
      } finally {
        setLoadingList(false);
      }
    },
    [loadPlayerWorkspace, selectedPlayerId],
  );

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleSelectPlayer = async (playerId: string) => {
    setSelectedPlayerId(playerId);
    const target = players.find((p) => p.player_id === playerId);
    if (!target) return;
    setApprovalNotice(null);
    setMatchError(null);
    setSelectedDay(null);
    try {
      await loadPlayerWorkspace(target);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load player records');
    }
  };

  const handleSubmitRegistration = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setRegError(null);
    setRegSubmitting(true);

    try {
      const response = await registerPlayer({
        parent_name: parentName,
        parent_email: parentEmail,
        first_name: playerFirstName,
        grade: Number(grade),
        football_level: footballLevel,
        training_slots: trainingSlots,
        weak_subjects: weakSubjects,
        strong_subjects: strongSubjects,
        consent_accepted: consentChecked,
      });
      setLastProfileResult(response);
      setShowRegisterForm(false);
      await refreshAll(response.player.player_id);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setRegError(`${err.code}: ${err.message}`);
      } else {
        setRegError(err instanceof Error ? err.message : 'Registration failed');
      }
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleRunTutorMatch = async () => {
    if (!selectedPlayer) return;
    setMatchError(null);
    setApprovalNotice(null);
    setMatchLoading(true);
    try {
      const result = await triggerTutorMatch(selectedPlayer.player_id);
      await loadPlayerWorkspace(selectedPlayer);
      if (result.matched && result.offer) {
        setApprovalNotice(
          `Offer ${result.offer.offer_id} created with status PENDING_PARENT_APPROVAL.`,
        );
      } else {
        setApprovalNotice('No eligible tutor slot was found without conflicts.');
      }
    } catch (err) {
      setMatchError(
        err instanceof ApiClientError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Tutor Match failed',
      );
    } finally {
      setMatchLoading(false);
    }
  };

  const pendingOffer =
    offers.find((o) => o.approval_status === 'PENDING_PARENT_APPROVAL') ?? null;
  const latestOffer = pendingOffer ?? offers[offers.length - 1] ?? null;

  const handleApproveOffer = async () => {
    if (!selectedPlayer || !pendingOffer?.approval_token) return;
    setMatchError(null);
    setApprovalNotice(null);
    setApprovalBusy(true);
    try {
      const approved = await approveOffer(pendingOffer.offer_id, pendingOffer.approval_token);
      await loadPlayerWorkspace(selectedPlayer);
      setFeedbackBookingId(approved.booking.booking_id);
      setApprovalNotice(
        `Whistle blown! Approved by ${approved.approvedByParentId}. Booking ${approved.booking.booking_id} CONFIRMED` +
          (approved.class_assistant
            ? ` (Class Assistant message ${approved.class_assistant.message_id}).`
            : '.'),
      );
    } catch (err) {
      setMatchError(
        err instanceof ApiClientError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Approval failed',
      );
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleRejectOffer = async () => {
    if (!selectedPlayer || !pendingOffer?.approval_token) return;
    setMatchError(null);
    setApprovalNotice(null);
    setApprovalBusy(true);
    try {
      const rejected = await rejectOffer(pendingOffer.offer_id, pendingOffer.approval_token);
      await loadPlayerWorkspace(selectedPlayer);
      if (rejected.alternativeMatch.matched && rejected.alternativeMatch.offer) {
        setApprovalNotice(
          `Offer ${rejected.offer.offer_id} rejected. Alternative offer ${rejected.alternativeMatch.offer.offer_id} is ready for approval.`,
        );
      } else {
        setApprovalNotice(`Offer ${rejected.offer.offer_id} rejected. No alternative match found.`);
      }
    } catch (err) {
      setMatchError(
        err instanceof ApiClientError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Rejection failed',
      );
    } finally {
      setApprovalBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!selectedPlayer) return;
    setMatchError(null);
    try {
      await cancelBookingById(bookingId);
      await loadPlayerWorkspace(selectedPlayer);
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Cancel booking failed');
    }
  };

  const handleSubmitFeedback = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedPlayer) return;
    const targetBookingId = feedbackBookingId.trim();
    if (!targetBookingId) {
      setFeedbackError('Select or enter a confirmed Booking ID first.');
      return;
    }

    setFeedbackError(null);
    setFeedbackSubmitting(true);
    try {
      const response = await submitFeedback({
        booking_id: targetBookingId,
        parent_id: selectedPlayer.parent_id,
        attended,
        understanding_rating: Number(understandingRating),
        tutor_rating: Number(tutorRating),
        homework_status: homeworkStatus,
        parent_comment: parentComment,
      });
      setLastFeedbackResult(response);
      setShowFeedbackForm(false);
      await loadPlayerWorkspace(selectedPlayer);
    } catch (err) {
      setFeedbackError(
        err instanceof ApiClientError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Feedback submission failed',
      );
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleRunFootballCoach = async () => {
    if (!selectedPlayer) return;
    setFootballError(null);
    setFootballNotice(null);
    setFootballLoading(true);
    try {
      const response = await triggerFootballCoach(selectedPlayer.player_id, footballGoals);
      if (response.plan_source === 'vetted-deterministic') {
        setFootballNotice(
          'The AI response did not match the plan format, so a safe plan using vetted drills was generated.',
        );
      }
      await loadPlayerWorkspace(selectedPlayer);
    } catch (err) {
      setFootballError(
        err instanceof ApiClientError
          ? `${err.code}: ${err.message}`
          : err instanceof Error
            ? err.message
            : 'Football Coach failed',
      );
    } finally {
      setFootballLoading(false);
    }
  };

  const latestBooking = bookings[bookings.length - 1] ?? null;
  const latestReport = reports[0] ?? null;
  const latestPlan = plans[0] ?? null;
  const confirmedBookingsCount = bookings.filter((b) => b.booking_status === 'CONFIRMED').length;

  const getDaySummary = (day: Weekday) => {
    const training = selectedPlayer?.training_slots.find((s) => s.day === day);
    const offerDay = pendingOffer && isoToWeekday(pendingOffer.proposed_start) === day ? pendingOffer : null;
    const bookedDay = bookings.find(
      (b) =>
        b.booking_status !== 'CANCELLED' &&
        isoToWeekday(b.start_at) === day,
    );
    const drill = latestPlan?.drills.find((d) => d.day === day);

    if (offerDay) {
      return {
        tag: `${day} • OFFER`,
        label: `${offerDay.subject} ${offerDay.proposed_start.slice(11, 16)}`,
        detail: `${day}: Proposed ${offerDay.subject} trial offer with ${offerDay.tutor_display_name ?? offerDay.tutor_id} (${offerDay.proposed_start.slice(11, 16)} UTC).`,
        tone: 'offer' as const,
      };
    }
    if (bookedDay) {
      return {
        tag: `${day} • BOOKED`,
        label: `Class ${bookedDay.start_at.slice(11, 16)}`,
        detail: `${day}: ${bookedDay.booking_status} tutoring session (${bookedDay.booking_id}) at ${bookedDay.start_at.slice(11, 16)} UTC.`,
        tone: 'booked' as const,
      };
    }
    if (training) {
      return {
        tag: day,
        label: `Pitch ${training.start_time}`,
        detail: `${day}: Protected football training ${training.start_time}–${training.end_time} (no tutoring overlap allowed).`,
        tone: 'training' as const,
      };
    }
    if (drill) {
      return {
        tag: day,
        label: `${String(drill.duration_minutes)}m Drill`,
        detail: `${day}: ${drill.session} (${String(drill.duration_minutes)} min).`,
        tone: 'drill' as const,
      };
    }
    return {
      tag: day,
      label: 'Full Rest Day',
      detail: `${day}: Open recovery & family rest day.`,
      tone: 'rest' as const,
    };
  };

  const activeDayDetail = selectedDay
    ? getDaySummary(selectedDay).detail
    : 'Tap a day to inspect schedule & rest balance';

  return (
    <div className="flex flex-col gap-6">
      {/* Top Toolbar: Player Switcher + Register Toggle */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-4">
        <div className="flex flex-wrap items-end gap-3">
          {players.length > 0 && (
            <div className="min-w-60">
              <SelectField
                label="Active Player Lineup"
                name="selectedPlayerId"
                value={selectedPlayerId}
                onChange={(e) => {
                  void handleSelectPlayer(e.target.value);
                }}
                options={players.map((p) => ({
                  value: p.player_id,
                  label: `${p.first_name} — Grade ${String(p.grade)} (${p.player_id})`,
                }))}
              />
            </div>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              void refreshAll();
            }}
          >
            Refresh Lineup
          </Button>
        </div>

        <Button
          variant={showRegisterForm ? 'secondary' : 'primary'}
          onClick={() => {
            setShowRegisterForm((prev) => !prev);
          }}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {showRegisterForm ? 'close' : 'person_add'}
          </span>
          <span>{showRegisterForm ? 'Close Registration' : 'Register New Player'}</span>
        </Button>
      </div>

      {/* Collapsible Registration & Consent Form (Agent 1: Profile Agent) */}
      {showRegisterForm && (
        <section className="rounded-xl border border-primary/40 bg-surface-container-low p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-lg font-semibold text-on-surface">
                Parent Registration &amp; Consent (Profile Agent)
              </h2>
              <p className="text-xs text-on-surface-variant">
                Validates fields + consent server-side, stores profile, logs Agent_Logs &amp; emits
                PLAYER_PROFILE_CREATED
              </p>
            </div>
            <StatusBadge tone="gold" label="Agent 1 • Kickoff" />
          </div>

          <form
            aria-label="Parent registration and consent"
            onSubmit={(e) => {
              void handleSubmitRegistration(e);
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <InputField
                label="Parent Name"
                name="parentName"
                required
                value={parentName}
                onChange={(e) => {
                  setParentName(e.target.value);
                }}
              />
              <InputField
                label="Parent Email"
                name="parentEmail"
                type="email"
                required
                value={parentEmail}
                onChange={(e) => {
                  setParentEmail(e.target.value);
                }}
              />
              <InputField
                label="Player First Name Only"
                name="playerFirstName"
                required
                value={playerFirstName}
                onChange={(e) => {
                  setPlayerFirstName(e.target.value);
                }}
              />
              <SelectField
                label="School Grade"
                name="grade"
                required
                value={grade}
                onChange={(e) => {
                  setGrade(e.target.value);
                }}
                options={[6, 7, 8, 9, 10, 11, 12].map((g) => ({
                  value: String(g),
                  label: `Grade ${String(g)}`,
                }))}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label="Football Level"
                name="footballLevel"
                value={footballLevel}
                onChange={(e) => {
                  setFootballLevel(e.target.value);
                }}
                options={[
                  { value: 'Development', label: 'Development' },
                  { value: 'Club Intermediate', label: 'Club Intermediate' },
                  { value: 'Academy Elite', label: 'Academy Elite' },
                ]}
              />
              <InputField
                label="Focus Subjects (Weak)"
                name="weakSubjects"
                required
                value={weakSubjects}
                onChange={(e) => {
                  setWeakSubjects(e.target.value);
                }}
              />
              <InputField
                label="Strong Subjects"
                name="strongSubjects"
                value={strongSubjects}
                onChange={(e) => {
                  setStrongSubjects(e.target.value);
                }}
              />
              <InputField
                label="Training Slots"
                name="trainingSlots"
                required
                hint="e.g. Tue 17:30-19:00, Thu 17:30-19:00"
                value={trainingSlots}
                onChange={(e) => {
                  setTrainingSlots(e.target.value);
                }}
              />
            </div>

            <CheckboxField
              name="consent"
              checked={consentChecked}
              onChange={(e) => {
                setConsentChecked(e.target.checked);
              }}
              label="I am the parent/guardian and consent to synthetic prototype processing. No child private contact details are collected."
            />

            {regError && (
              <div
                role="alert"
                className="rounded-lg border border-error/40 bg-error-container px-3 py-2 text-xs text-on-error-container"
              >
                {regError}
              </div>
            )}

            <Button type="submit" variant="primary" disabled={regSubmitting}>
              {regSubmitting ? 'Running Profile Agent…' : 'Register & Run Profile Agent'}
            </Button>
          </form>
        </section>
      )}

      {loadingList && <LoadingState message="Loading Parent Matchday Hub…" />}

      {loadError && (
        <ErrorState
          title="Unable to load parent workspace"
          message={loadError}
          onRetry={() => {
            void refreshAll();
          }}
        />
      )}

      {!loadingList && !loadError && !selectedPlayer && (
        <EmptyState
          title="No player records in database yet"
          description="Click Register New Player above or run `npm run seed` to load synthetic players."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setShowRegisterForm(true);
              }}
            >
              Register New Player
            </Button>
          }
        />
      )}

      {!loadingList && !loadError && selectedPlayer && (
        <>
          <StadiumHeroBanner
            eyebrow="MATCHDAY CLUBHOUSE • GRADES 6–12"
            title={`Welcome to Matchday, ${selectedPlayer.first_name}!`}
            description={`${selectedPlayer.first_name}'s squad has ${String(confirmedBookingsCount)} confirmed tutoring ${confirmedBookingsCount === 1 ? 'session' : 'sessions'}, ${pendingOffer ? '1 tutor trial awaiting your whistle gate' : '0 pending tutor approvals'}, and ${String(reports.length)} progress ${reports.length === 1 ? 'report' : 'reports'}.`}
            rightSlot={
              <a
                href="#approval-card"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 font-label text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  sports
                </span>
                {pendingOffer ? 'Review Tutor Offer' : 'Open Whistle Gate'}
              </a>
            }
          />

          {/* Weekly Pitch & Study Lineup Strip */}
          <section className="flex flex-col gap-4 rounded-xl border border-secondary bg-secondary-container p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
                  calendar_month
                </span>
                <h2 className="font-title text-base font-semibold text-on-secondary-container">
                  {selectedPlayer.first_name}&apos;s Weekly Pitch &amp; Study Lineup
                </h2>
              </div>
              <span className="font-label text-xs font-semibold text-on-secondary-container">
                {activeDayDetail}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {WEEKDAYS.map((day) => {
                const info = getDaySummary(day);
                const isSelected = selectedDay === day;
                const borderClass =
                  info.tone === 'offer'
                    ? 'border-2 border-primary'
                    : info.tone === 'booked'
                      ? 'border border-secondary'
                      : isSelected
                        ? 'border border-primary'
                        : 'border border-outline-variant';

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => {
                      setSelectedDay(day);
                    }}
                    className={`flex flex-col gap-1 rounded-lg bg-surface-container p-2.5 text-left transition-colors hover:bg-surface-container-high ${borderClass}`}
                  >
                    <span
                      className={`font-label text-[11px] font-medium ${
                        info.tone === 'offer'
                          ? 'text-primary'
                          : info.tone === 'booked'
                            ? 'text-secondary'
                            : 'text-outline'
                      }`}
                    >
                      {info.tag}
                    </span>
                    <span
                      className={`font-label text-xs font-semibold ${
                        info.tone === 'offer'
                          ? 'text-primary'
                          : info.tone === 'drill' || info.tone === 'rest'
                            ? 'text-secondary'
                            : 'text-on-surface'
                      }`}
                    >
                      {info.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Top Row: Player Card (5 cols) + Parent Whistle Gate (7 cols) */}
          <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <article className="flex h-full flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-5">
              <div className="flex flex-col gap-4">
                <header className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary font-headline text-xl font-bold text-on-primary">
                      #{String(selectedPlayer.grade)}
                    </div>
                    <div>
                      <h2 className="font-title text-lg font-semibold text-on-surface">
                        {selectedPlayer.first_name}
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        Grade {String(selectedPlayer.grade)} •{' '}
                        {selectedPlayer.football_level.replace('_', ' ')}
                      </p>
                    </div>
                  </div>
                  <StatusBadge
                    tone="pitch"
                    label={
                      selectedPlayer.consent_status === 'GRANTED'
                        ? 'Consent Verified'
                        : selectedPlayer.consent_status
                    }
                  />
                </header>

                <p className="text-sm leading-relaxed text-on-surface-variant">
                  {lastProfileResult?.profile_agent &&
                  lastProfileResult.player.player_id === selectedPlayer.player_id
                    ? lastProfileResult.profile_agent.profile_summary
                    : `Profile Agent locked in ${selectedPlayer.first_name}'s training days (${selectedPlayer.training_slots.map((s) => `${s.day} ${s.start_time}`).join(', ')}) so tutoring slots never clash.`}
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-outline-variant bg-surface-container p-3">
                    <div className="font-label text-[11px] font-medium text-outline">
                      Focus Subject
                    </div>
                    <div className="mt-0.5 font-title text-sm font-semibold text-primary">
                      {selectedPlayer.weak_subjects.join(', ')}
                    </div>
                  </div>
                  <div className="rounded-lg border border-outline-variant bg-surface-container p-3">
                    <div className="font-label text-[11px] font-medium text-outline">
                      Strong Subject
                    </div>
                    <div className="mt-0.5 font-title text-sm font-semibold text-secondary">
                      {selectedPlayer.strong_subjects.join(', ') || '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-outline-variant pt-3 text-xs">
                <span className="font-label text-outline">Player ID</span>
                <span className="font-mono text-on-surface-variant">
                  {selectedPlayer.player_id} • {selectedPlayer.profile_status}
                </span>
              </div>
            </article>

            {/* Parent Whistle Gate: Tutor Trial Offer */}
            <article
              id="approval-card"
              className="flex h-full flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6 lg:col-span-7"
            >
              <div className="flex flex-col gap-4">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                      sports
                    </span>
                    <div>
                      <h2 className="font-title text-lg font-semibold text-on-surface">
                        Parent Whistle Gate: Tutor Trial Offer
                      </h2>
                      <p className="text-xs text-on-surface-variant">
                        Proposed by Tutor Match Agent •{' '}
                        {latestOffer ? `Offer ID: ${latestOffer.offer_id}` : 'No offer generated yet'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      disabled={matchLoading}
                      onClick={() => {
                        void handleRunTutorMatch();
                      }}
                    >
                      {matchLoading ? 'Scouting…' : 'Find Tutor Match (Agent 2)'}
                    </Button>
                    {latestOffer && (
                      <StatusBadge
                        tone={
                          latestOffer.approval_status === 'CONFIRMED'
                            ? 'pitch'
                            : latestOffer.approval_status === 'REJECTED'
                              ? 'danger'
                              : 'gold'
                        }
                        label={latestOffer.approval_status}
                      />
                    )}
                  </div>
                </header>

                {!latestOffer ? (
                  <EmptyState
                    title="No tutor offers scouted yet"
                    description='Click "Find Tutor Match (Agent 2)" to run deterministic conflict filtering and propose an offer.'
                  />
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="rounded-lg border border-outline-variant bg-surface-container p-3.5">
                        <div className="font-label text-[11px] font-medium text-outline">
                          Matched Coach
                        </div>
                        <div className="mt-1 font-title text-sm font-semibold text-on-surface">
                          {latestOffer.tutor_display_name ?? latestOffer.tutor_id}
                        </div>
                        <div className="text-xs text-on-surface-variant">{latestOffer.subject}</div>
                      </div>
                      <div className="rounded-lg border border-outline-variant bg-surface-container p-3.5">
                        <div className="font-label text-[11px] font-medium text-outline">
                          Proposed Slot (UTC)
                        </div>
                        <div className="mt-1 font-mono text-sm font-medium text-on-surface tabular-nums">
                          {latestOffer.proposed_start.slice(0, 16).replace('T', ' ')}
                        </div>
                        <div className="text-xs text-secondary">Zero pitch overlap</div>
                      </div>
                      <div className="rounded-lg border border-outline-variant bg-surface-container p-3.5">
                        <div className="font-label text-[11px] font-medium text-outline">
                          Match Score
                        </div>
                        <div className="mt-1 font-mono text-sm font-semibold text-primary tabular-nums">
                          {String(latestOffer.match_score)} / 100
                        </div>
                        <div className="text-xs text-on-surface-variant">Verified availability</div>
                      </div>
                    </div>

                    <p className="text-sm text-on-surface-variant">{latestOffer.match_reason}</p>
                  </>
                )}

                {matchError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-error/40 bg-error-container px-3 py-2 text-xs text-on-error-container"
                  >
                    {matchError}
                  </div>
                )}

                {approvalNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-lg border border-secondary/40 bg-secondary-container px-3 py-2 text-xs text-on-secondary-container"
                  >
                    {approvalNotice}
                  </div>
                )}
              </div>

              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    disabled={
                      approvalBusy ||
                      !pendingOffer ||
                      !pendingOffer.approval_token ||
                      pendingOffer.approval_status !== 'PENDING_PARENT_APPROVAL'
                    }
                    onClick={() => {
                      void handleApproveOffer();
                    }}
                  >
                    {approvalBusy ? 'Processing…' : 'Approve Trial Offer'}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={
                      approvalBusy ||
                      !pendingOffer ||
                      !pendingOffer.approval_token ||
                      pendingOffer.approval_status !== 'PENDING_PARENT_APPROVAL'
                    }
                    onClick={() => {
                      void handleRejectOffer();
                    }}
                  >
                    Reject &amp; Rematch
                  </Button>
                </div>
                {latestOffer && (
                  <span className="font-mono text-[11px] text-outline tabular-nums">
                    Expires {latestOffer.expires_at.slice(0, 10)}
                  </span>
                )}
              </footer>
            </article>
          </section>

          {/* Bottom Row: Upcoming Class, Matchday Progress Report, Football Coach Plan */}
          <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3">
            {/* Upcoming Class (Class Assistant) */}
            <article className="flex h-full flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6">
              <div className="flex flex-col gap-4">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-title text-lg font-semibold text-on-surface">
                      Upcoming Class
                    </h2>
                    <p className="text-xs text-on-surface-variant">Managed by Class Assistant</p>
                  </div>
                  {latestBooking && (
                    <StatusBadge
                      tone={
                        latestBooking.booking_status === 'CANCELLED'
                          ? 'danger'
                          : latestBooking.booking_status === 'CONFIRMED' ||
                              latestBooking.booking_status === 'RESCHEDULED'
                            ? 'pitch'
                            : 'neutral'
                      }
                      label={latestBooking.booking_status}
                    />
                  )}
                </header>

                {!latestBooking ? (
                  <EmptyState
                    title="No bookings yet"
                    description="Approve a tutor offer above to confirm a class and trigger Class Assistant reminders."
                  />
                ) : (
                  <>
                    <div className="flex flex-col gap-1 rounded-lg border border-outline-variant bg-surface-container p-4">
                      <div className="font-title text-base font-semibold text-on-surface">
                        {latestBooking.tutor_display_name ?? latestBooking.tutor_id}
                      </div>
                      <div className="font-mono text-sm font-medium text-primary tabular-nums">
                        {latestBooking.start_at.slice(0, 16).replace('T', ' ')} UTC
                      </div>
                      <div className="text-xs text-on-surface-variant">
                        Booking {latestBooking.booking_id}
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-on-surface-variant">24h &amp; 1h Reminders</span>
                        <span className="font-semibold text-secondary">
                          {latestBooking.booking_status === 'CANCELLED' ? 'Cancelled' : 'Scheduled'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-on-surface-variant">Total Player Bookings</span>
                        <span className="font-mono text-on-surface">{String(bookings.length)}</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-outline-variant pt-3 text-xs">
                <span className="text-outline">Parent copied on all class emails.</span>
                {latestBooking &&
                  (latestBooking.booking_status === 'CONFIRMED' ||
                    latestBooking.booking_status === 'RESCHEDULED') && (
                    <Button
                      variant="danger"
                      onClick={() => {
                        void handleCancelBooking(latestBooking.booking_id);
                      }}
                    >
                      Cancel
                    </Button>
                  )}
              </div>
            </article>

            {/* Academic Progress Report & Feedback Form */}
            <article className="flex h-full flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6">
              <div className="flex flex-col gap-4">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-title text-lg font-semibold text-on-surface">
                      Matchday Progress Report
                    </h2>
                    <p className="text-xs text-on-surface-variant">Generated by Progress Agent</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {latestReport && (
                      <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 font-mono text-[11px] text-on-surface-variant">
                        {latestReport.report_id}
                      </span>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setShowFeedbackForm((prev) => !prev);
                      }}
                    >
                      {showFeedbackForm ? 'Close' : 'Feedback'}
                    </Button>
                  </div>
                </header>

                {showFeedbackForm ? (
                  <form
                    aria-label="Post-class feedback"
                    onSubmit={(e) => {
                      void handleSubmitFeedback(e);
                    }}
                    className="space-y-3"
                  >
                    <InputField
                      label="Booking ID"
                      name="feedbackBookingId"
                      placeholder="BKG-..."
                      required
                      value={feedbackBookingId}
                      onChange={(e) => {
                        setFeedbackBookingId(e.target.value);
                      }}
                    />
                    <CheckboxField
                      name="attended"
                      checked={attended}
                      onChange={(e) => {
                        setAttended(e.target.checked);
                      }}
                      label="Player attended session"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <SelectField
                        label="Understanding"
                        name="understandingRating"
                        value={understandingRating}
                        onChange={(e) => {
                          setUnderstandingRating(e.target.value);
                        }}
                        options={['1', '2', '3', '4', '5'].map((n) => ({
                          value: n,
                          label: `${n} / 5`,
                        }))}
                      />
                      <SelectField
                        label="Homework"
                        name="homeworkStatus"
                        value={homeworkStatus}
                        onChange={(e) => {
                          setHomeworkStatus(
                            e.target.value as 'COMPLETED' | 'PARTIAL' | 'PENDING' | 'NOT_ASSIGNED',
                          );
                        }}
                        options={[
                          { value: 'COMPLETED', label: 'Completed' },
                          { value: 'PARTIAL', label: 'Partial' },
                          { value: 'PENDING', label: 'Pending' },
                          { value: 'NOT_ASSIGNED', label: 'Not Assigned' },
                        ]}
                      />
                    </div>
                    <SelectField
                      label="Tutor Rating"
                      name="tutorRating"
                      value={tutorRating}
                      onChange={(e) => {
                        setTutorRating(e.target.value);
                      }}
                      options={['1', '2', '3', '4', '5'].map((n) => ({
                        value: n,
                        label: `${n} / 5`,
                      }))}
                    />
                    <TextareaField
                      label="Parent Observation"
                      name="parentComment"
                      required
                      value={parentComment}
                      onChange={(e) => {
                        setParentComment(e.target.value);
                      }}
                    />
                    {feedbackError && (
                      <p
                        role="alert"
                        className="rounded border border-error/40 bg-error-container px-2.5 py-1.5 text-xs text-on-error-container"
                      >
                        {feedbackError}
                      </p>
                    )}
                    <Button type="submit" variant="primary" disabled={feedbackSubmitting}>
                      {feedbackSubmitting ? 'Generating…' : 'Submit Feedback & Run Progress Agent'}
                    </Button>
                  </form>
                ) : !latestReport ? (
                  <EmptyState
                    title="No progress reports yet"
                    description='Click "Feedback" after a confirmed class to trigger Progress Agent.'
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-outline-variant bg-surface-container p-2.5">
                        <div className="font-label text-[11px] font-medium text-outline">
                          Window
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-secondary">
                          {latestReport.evidence_window}
                        </div>
                      </div>
                      <div className="rounded-lg border border-outline-variant bg-surface-container p-2.5">
                        <div className="font-label text-[11px] font-medium text-outline">
                          Report Source
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-primary">
                          {lastFeedbackResult?.progress_agent.report?.report_id ===
                          latestReport.report_id
                            ? (lastFeedbackResult.progress_agent.report_source ?? 'saved')
                            : 'Persisted'}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="font-label font-semibold text-on-surface">Strengths</div>
                      <ul className="space-y-0.5 text-on-surface-variant">
                        {latestReport.strengths.map((s) => (
                          <li key={s}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="font-label font-semibold text-on-surface">Next Steps</div>
                      <ul className="space-y-0.5 text-on-surface-variant">
                        {latestReport.next_steps.map((s) => (
                          <li key={s}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-outline-variant pt-3 text-xs">
                <span className="text-outline">Emailed to parent &amp; authorized tutor</span>
                <span className="material-symbols-outlined text-[18px] text-secondary" aria-hidden="true">
                  mark_email_read
                </span>
              </div>
            </article>

            {/* Interactive Football Drills & Safety Plan */}
            <article className="flex h-full flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-6">
              <div className="flex flex-col gap-4">
                <header className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-title text-lg font-semibold text-on-surface">
                      Football Coach Plan
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      {latestPlan ? `Week of ${latestPlan.week_start}` : 'Safe drills & recovery'}
                    </p>
                  </div>
                  {latestPlan && (
                    <span className="rounded-full bg-secondary-container px-2.5 py-0.5 font-mono text-[11px] text-on-secondary-container">
                      {latestPlan.plan_id}
                    </span>
                  )}
                </header>

                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <InputField
                      label="Weekly Goal / Note"
                      name="footballGoals"
                      value={footballGoals}
                      onChange={(e) => {
                        setFootballGoals(e.target.value);
                      }}
                    />
                  </div>
                  <Button
                    variant="primary"
                    disabled={footballLoading}
                    onClick={() => {
                      void handleRunFootballCoach();
                    }}
                  >
                    {footballLoading ? 'Generating…' : 'Generate Plan'}
                  </Button>
                </div>

                {footballError && (
                  <p
                    role="alert"
                    className="rounded border border-error/40 bg-error-container px-2.5 py-1.5 text-xs text-on-error-container"
                  >
                    {footballError}
                  </p>
                )}

                {footballNotice && (
                  <p
                    role="status"
                    className="rounded border border-secondary/40 bg-secondary-container px-2.5 py-1.5 text-xs text-on-secondary-container"
                  >
                    {footballNotice}
                  </p>
                )}

                {!latestPlan ? (
                  <EmptyState
                    title="No weekly plan generated"
                    description='Click "Generate Plan" to build non-overloading football drills.'
                  />
                ) : (
                  <div className="flex flex-col gap-2">
                    {latestPlan.drills.map((drill) => {
                      const key = `${latestPlan.plan_id}-${drill.day}-${drill.session}`;
                      const checked = Boolean(completedDrills[key]);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setCompletedDrills((prev) => ({ ...prev, [key]: !checked }));
                          }}
                          className="flex items-center justify-between gap-2 rounded-lg border border-outline-variant bg-surface-container p-2.5 text-left transition-colors hover:bg-surface-container-high"
                        >
                          <div className="min-w-0">
                            <span className="mr-2 font-label text-xs font-semibold text-primary">
                              {drill.day}
                            </span>
                            <span className="text-xs text-on-surface">{drill.session}</span>
                          </div>
                          <span
                            className={`material-symbols-outlined shrink-0 text-[18px] ${
                              checked ? 'text-secondary' : 'text-outline'
                            }`}
                            aria-hidden="true"
                          >
                            {checked ? 'check_circle' : 'radio_button_unchecked'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-outline-variant bg-surface-container-highest p-3">
                <span
                  className="material-symbols-outlined shrink-0 text-[18px] text-warning"
                  aria-hidden="true"
                >
                  health_and_safety
                </span>
                <p className="font-label text-[11px] leading-snug text-on-surface-variant">
                  {latestPlan
                    ? latestPlan.rest_notes
                    : 'General guidance only. For pain or injury, tell a parent and consult a doctor or physiotherapist.'}
                </p>
              </div>
            </article>
          </section>
        </>
      )}
    </div>
  );
}
