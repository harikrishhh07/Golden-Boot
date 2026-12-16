# Golden Boots Data Dictionary (`GOLDEN_BOOTS_MASTER_DATABASE`)

All timestamps use **ISO 8601 format with explicit timezone** (e.g., `2026-12-15T18:00:00Z` or `+05:30`). All prototype records are synthetic.

## Tabs & Schemas

1. **`Players`** (`player_id` prefix: `PLR-`)
   - `player_id`, `first_name` (minimal child data; no full name/photo/school/address), `grade` (`6..12`), `football_level` (`DEVELOPMENT | CLUB_INTERMEDIATE | ACADEMY_ELITE`), `training_slots` (JSON array), `weak_subjects` (JSON array), `strong_subjects` (JSON array), `parent_id`, `consent_status` (`PENDING | GRANTED | REVOKED`), `profile_status` (`DRAFT | ACTIVE | ARCHIVED`)
2. **`Parents`** (`parent_id` prefix: `PAR-`)
   - `parent_id`, `parent_name`, `parent_email` (unique), `consent_timestamp`, `consent_version`, `account_status` (`ACTIVE | SUSPENDED`)
3. **`Tutors`** (`tutor_id` prefix: `TUT-`)
   - `tutor_id`, `tutor_display_name`, `subjects` (JSON array), `grades_supported` (JSON array of integers `6..12`), `tutor_email`, `meeting_link`, `active_status` (`ACTIVE | INACTIVE`)
4. **`Tutor_Availability`** (`availability_id` prefix: `AVL-`)
   - `availability_id`, `tutor_id`, `day_of_week` (`MON..SUN`), `start_time` (`HH:MM`), `end_time` (`HH:MM`), `timezone`
5. **`Match_Offers`** (`offer_id` prefix: `OFF-`)
   - `offer_id`, `player_id`, `tutor_id`, `subject`, `proposed_start`, `proposed_end`, `match_score` (`0..100`), `match_reason`, `approval_status` (`OFFERED | PENDING_PARENT_APPROVAL | CONFIRMED | REJECTED | EXPIRED`), `expires_at`
6. **`Bookings`** (`booking_id` prefix: `BKG-`)
   - `booking_id`, `offer_id` (unique — one booking per offer), `player_id`, `tutor_id`, `start_at`, `end_at`, `booking_status` (`PENDING_PARENT_APPROVAL | CONFIRMED | RESCHEDULED | CANCELLED | COMPLETED`), `parent_approval_at`
7. **`Feedback`** (`feedback_id` prefix: `FBK-`)
   - `feedback_id`, `booking_id` (unique — prevents duplicate reports from duplicate submissions), `attended` (`true | false`), `understanding_rating` (`1..5`), `tutor_rating` (`1..5`), `homework_status` (`COMPLETED | PARTIAL | PENDING | NOT_ASSIGNED`), `parent_comment`, `submitted_at`
8. **`Progress_Reports`** (`report_id` prefix: `RPT-`)
   - `report_id`, `player_id`, `evidence_window`, `strengths` (JSON array), `improvement_areas` (JSON array), `next_steps` (JSON array), `generated_at`
9. **`Football_Plans`** (`plan_id` prefix: `FBP-`)
   - `plan_id`, `player_id`, `week_start` (`YYYY-MM-DD`), `drills` (JSON array), `wellbeing_tips` (JSON array), `rest_notes`, `generated_at`
10. **`Agent_Logs`** (`execution_id` prefix: `EXE-`)
    - `execution_id`, `agent_name`, `event_name`, `player_id`, `correlation_id`, `status` (`STARTED | SUCCESS | FAILED | SKIPPED_DUPLICATE`), `started_at`, `completed_at`, `output_ref`, `error_summary`
