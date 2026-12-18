# Golden Boots – coach assessment pilot: end-to-end demo run

Executed: 2026-12-18T08:01:33.378Z
Runtime: Apps Script Code.gs driven by the local Google-service mocks in `automation/coach-assessment/simulator/` (no network access required).

The same Code.gs is deployed unchanged to script.google.com for the live
Google-connected run; see automation/coach-assessment/README.md.

## Result: ALL CHECKS PASSED

| # | Check | Result |
|---|-------|--------|
| 1 | setupPilot created the pilot workbook with all master tabs | PASS |
| 2 | One reusable master form was created | PASS |
| 3 | Five separate prefilled links were generated (one per player) | PASS |
| 4 | Coach email addresses were bound to the signed-in admin account | PASS |
| 5 | Fitness due / sprint not due flags carried into each pilot row | PASS |
| 6 | FORM_TRACKER holds one pending row per player before class end | PASS |
| 7 | Scheduler poll before the class end time sends nothing | PASS |
| 8 | Class-end trigger sent exactly one email | PASS |
| 9 | Coach email went to the assigned coach inbox only | PASS |
| 10 | Coach email subject follows EMAIL_TEMPLATE | PASS |
| 11 | Coach email contains all five player-specific links | PASS |
| 12 | TEST_5_PLAYERS email status flipped to Sent for all rows | PASS |
| 13 | CLASS_SCHEDULE class status advanced to Completed | PASS |
| 14 | A repeated class-end trigger does not send a second email | PASS |
| 15 | Five attendance records were captured (one per player) | PASS |
| 16 | Attendance statuses recorded as submitted (Present/Late/Absent) | PASS |
| 17 | Technical assessment ratings were stored for assessed players | PASS |
| 18 | Physical assessment results captured for the scheduled fitness test | PASS |
| 19 | Fitness results mapped to protocol columns (endurance/agility/power) | PASS |
| 20 | Sprint tab stays empty when no sprint test is scheduled | PASS |
| 21 | Performance Agent produced one report per submitted player | PASS |
| 22 | PLAYER_PERFORMANCE holds the latest record for each player | PASS |
| 23 | Technical averages computed by the Performance Agent | PASS |
| 24 | Submission status recorded for every player | PASS |
| 25 | A duplicate form submission is skipped, not double-recorded | PASS |
| 26 | Tampered system fields are rejected by the submission validator | PASS |
| 27 | Rejection was logged and an admin alert email was sent | PASS |

## Events captured in AUTOMATION_LOG

- `COACH_EMAIL` / `SENDING` -- Sending one email with 5 prefilled form links.
- `COACH_EMAIL_LINK` / `SENT` -- Included in class email.
- `COACH_EMAIL_LINK` / `SENT` -- Included in class email.
- `COACH_EMAIL_LINK` / `SENT` -- Included in class email.
- `COACH_EMAIL_LINK` / `SENT` -- Included in class email.
- `COACH_EMAIL_LINK` / `SENT` -- Included in class email.
- `COACH_EMAIL` / `SENT` -- Email sent with 5 prefilled links.
- `CLASS_END_TRIGGER` / `SKIPPED_DUPLICATE` -- Email already sent for this class instance.
- `FORM_SUBMISSION` / `SUCCESS` -- Assessment stored. Report: RPT-GB-TEST-001-PLAYER-001
- `FORM_SUBMISSION` / `SUCCESS` -- Assessment stored. Report: RPT-GB-TEST-001-PLAYER-002
- `FORM_SUBMISSION` / `SUCCESS` -- Assessment stored. Report: RPT-GB-TEST-001-PLAYER-003
- `FORM_SUBMISSION` / `SUCCESS` -- Assessment stored. Report: RPT-GB-TEST-001-PLAYER-004
- `FORM_SUBMISSION` / `SUCCESS` -- Assessment stored. Report: RPT-GB-TEST-001-PLAYER-005
- `FORM_SUBMISSION` / `SKIPPED_DUPLICATE` -- Response already processed for this player and class.
- `FORM_SUBMISSION` / `FAILED` -- handleSubmission_: no matching pilot row for GB-TEST-001 / PLAYER-999
