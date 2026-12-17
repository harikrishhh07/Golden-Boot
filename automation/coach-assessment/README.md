# Coach and physical assessment pilot

This Google Apps Script implements the first five-player pilot from the supplied
Golden Boots master workbook. It creates a separate Google spreadsheet, a single
reusable post-class assessment form, prefilled player links, a five-minute
class-end scheduler, submission processing, player reports, and automation logs.

The pilot fixture uses synthetic players only, `Asia/Dubai`, fitness testing due,
and sprint testing not due. The scheduled class is Dec 20, 2026, 16:00–17:00.
`runPilotNow()` is the controlled demonstration path; it bypasses the time gate
but still uses the normal duplicate protection and one-email delivery path.

## Deploy

1. Sign in to the academy Google account and create a standalone Apps Script
   project at <https://script.new>.
2. Replace the starter file contents with `Code.gs`.
3. Run `setupPilot()` and approve the requested Google Sheets, Forms, and Gmail
   permissions. The script creates a dedicated pilot workbook and reusable form,
   links form responses to that workbook, and installs the scheduled and
   submission triggers.
4. Review the pilot workbook's `START_HERE`, `TEST_5_PLAYERS`, and `FORM_TRACKER`
   tabs. The synthetic fixture's placeholder coach address is replaced with the
   signed-in account, per the pilot approval.
5. Run `runPilotNow()` to send one email with all five prefilled links to the
   signed-in account. It is not necessary to wait for the fixture's scheduled
   class end time.
6. Submit one form for each synthetic player. Results are saved to the
   assessment tabs and `PERFORMANCE_REPORTS`; `PLAYER_PERFORMANCE` contains the
   latest individual record. Duplicate responses for a class/player pair are
   skipped and logged.

The periodic trigger checks for the scheduled end time in `Asia/Dubai` every
five minutes. A cancelled class is not emailed. A partial or indeterminate
email status blocks automatic resend and raises an admin alert; an administrator
must review and reset the pilot row before retrying.

## Local end-to-end demonstration

The full workflow can be demonstrated without any Google account or network
access by executing the same `Code.gs` against the mocked Google services in
`automation/coach-assessment/simulator/`:

```bash
npm run demo:coach-assessment
```

The run performs setup, a pre-class-end scheduler poll (proving the time gate),
the class-end trigger, the single coach email with five prefilled links, five
coach submissions, a duplicate submission, and a tampered submission. It asserts
27 checks and writes the resulting workbook state, the captured coach email, the
admin alert email, and a pass/fail report to `automation/coach-assessment/demo-output/`
(the committed files are evidence of the latest passing run). Exit code is
non-zero when any check fails, so it is usable as a regression gate.

## Requirement coverage (master template scope)

1. Coach Agent schedule monitoring and completed-class detection —
   `checkDueClasses()` plus `CLASS_SCHEDULE`/`EXTRA_CLASSES` status handling.
2. Trigger at scheduled class end time — five-minute time-based trigger with a
   timezone-aware end-time gate; cancelled classes never fire.
3. One reusable master Google Form built from `MASTER_FORM_TEMPLATE` —
   `buildMasterForm_()`; one form is created once and reused for every player
   and class.
4. Five prefilled player-specific links — `preparePilotRows_()` generates one
   prefilled URL per player via the Form prefill mechanism.
5. One automated email to the assigned coach with all five links —
   `processClassInstance_()` sends a single email following the workbook's
   `EMAIL_TEMPLATE`.
6. Coach submission workflow (attendance, technical, fitness when scheduled,
   sprint when scheduled, observations, comments) — `onAssessmentSubmit()` →
   `validateSubmission_()` → assessment tab writers.
7. Physical assessment capture — `recordFitness_()` writes
   `PHYSICAL_ASSESSMENT_RESULTS` and maps protocol results into
   `FITNESS_ASSESSMENT`; `recordSprint_()` writes `SPRINT_ASSESSMENT`.
8. Performance Agent analysis and player record updates —
   `runPerformanceAgent_()` writes `PERFORMANCE_REPORTS` and upserts
   `PLAYER_PERFORMANCE`.
9. Performance reports and submission tracking — `PERFORMANCE_REPORTS`,
   `PLAYER_PERFORMANCE`, `FORM_TRACKER`, and `TEST_5_PLAYERS` statuses.
10. Duplicate prevention, error logging and admin alerts — send-level and
    submission-level duplicate guards, `AUTOMATION_LOG`, and admin alert email
    via `logAndAlert_()`.

## Pilot boundaries

- The Google Form's system-filled fields are prefilled, not locked by Google
  Forms. The submission handler validates the class, coach, team, and player IDs.
- Fitness and sprint questions are optional in the form UI because Google Forms
  does not support conditional required fields for this layout. The handler
  enforces required values when the corresponding test is due.
- Fitness results are preserved in `PHYSICAL_ASSESSMENT_RESULTS`; named
  endurance, agility, and explosive-power tests are additionally mapped to the
  matching columns in `FITNESS_ASSESSMENT`.
- The Performance Agent reports measured ratings and coach observations. It
  does not infer a trend from a single assessment or send reports to parents.
- Do not use real player records until the pilot has been reviewed and the
  academy has approved consent, access controls, scoring protocols, and the
  operational schedule.
