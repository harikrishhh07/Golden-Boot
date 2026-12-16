# Child Safety & Guardrails (`Golden Boots`)

Child safety is enforced deterministically in server code, schemas, and n8n workflow contracts:

1. **Minimal Child Data Collection**
   - Collects only `first_name`, `grade` (`6–12`), `football_level`, `training_slots`, and academic subject preferences.
   - Prohibits collecting photos, school names, home addresses, or child private email/phone contact details.
2. **Parent-in-Charge & Explicit Consent**
   - `Parents` is the primary account. `registerParentAndPlayer()` and `runProfileAgent()` block execution (`403 CONSENT_REQUIRED`) unless `consent_accepted === true` and `consent_status === 'GRANTED'`.
3. **Deterministic Parent Approval Gate**
   - `Tutor Match Agent` writes `Match_Offers` strictly as `PENDING_PARENT_APPROVAL` and creates zero bookings.
   - `approveTutorOffer()` requires a valid, unexpired, single-use HMAC-SHA256 approval token tied to `(offer_id, parent_id, player_id)`.
   - `Class Assistant` blocks (`403 CLASS_ASSISTANT_BLOCKED`) any pending, rejected, expired, or cancelled booking.
4. **Parent-Mediated Communications & Role Scoping**
   - `assertParentMediatedEmail()` enforces that `parent_email` is always included in `to` or `cc`; children are never contacted directly.
   - `assertPlayerReadAccess()` and `GET /api/tutors/:tutorId/dashboard` restrict tutors to confirmed/completed assigned students only and deny access (`403`) to unassigned students, private parent info, and football plans.
5. **Safe Football Guidance & Medical Escalation**
   - `detectPainOrInjuryMention()` routes any pain/injury mention to a deterministic rest-first escalation plan instructing the player to tell a parent and consult a qualified doctor or physiotherapist.
   - `validateFootballPlanSafety()` blocks supplements, medications, restrictive diets, training-day overload, or train-through-pain phrasing.
6. **Synthetic Data & Retention**
   - All prototype datasets (`sample-data/synthetic-seed.json`) and tests use synthetic records only.
   - Before any real-family pilot, obtain explicit family consent and establish retention/deletion policies with the program mentor.
