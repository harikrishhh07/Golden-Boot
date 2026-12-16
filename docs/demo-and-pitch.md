# Demo Script & Pitch Deck Outline (Phase 14)

## 2–3 Minute Live Demo Sequence (Synthetic Demo Scenario)
Use synthetic player data (`npm run seed` or register a fresh synthetic player live) and keep a static backup screenshot of the **Agent Control Center** in case external services are unavailable.

| Time | Screen / Action | Proof Point & Named Agent |
| :--- | :--- | :--- |
| **0:00–0:20** | **Landing Page** (`/`) | Explain the conflict between youth football training schedules and school support; show child-safety guardrails. |
| **0:20–0:40** | **Parent Dashboard → Registration** (`/parent`) | Submit synthetic parent consent + Grade 8 player; show **Profile Agent** normalizing training slots and emitting `PLAYER_PROFILE_CREATED`. |
| **0:40–1:00** | **Parent Dashboard → Tutor Offer** | Click **Find Tutor Match (Agent 2)**; show **Tutor Match Agent** excluding training conflicts and proposing a `PENDING_PARENT_APPROVAL` offer. Click **Approve Trial Offer** (single-use parent token gate). |
| **1:00–1:20** | **Class Assistant Result & Bookings** | Show **Class Assistant** confirmation, scheduled 24h/1h reminder status, and feedback link for the `CONFIRMED` booking. |
| **1:20–1:40** | **Feedback & Progress Report** | Submit post-class feedback; show **Progress Agent** separating measured facts from subjective parent notes in `Progress_Reports`. |
| **1:40–2:00** | **Weekly Football Plan** | Click **Generate Plan (Agent 5)**; show **Football Coach** scheduling light drills only on non-training days with doctor/parent safety escalation notice. |
| **2:00–2:30** | **Agent Control Center** (`/control-center`) & **Tutor Scope** (`/tutor`) | Show all five named agents' live execution logs, correlation IDs, and server-scoped tutor access; close with business model. |

## Pitch Deck Outline (8 Slides)
1. **Title & Vision:** Golden Boots — support the player and the student.
2. **Problem:** Young footballers (grades 6–12) and parents struggle to coordinate academy/club training schedules with academic tutoring.
3. **Solution:** Parent-led AI coordination across tutoring, class reminders, progress reporting, and safe football guidance.
4. **Five-Agent Architecture:** Profile Agent, Tutor Match Agent, Class Assistant, Progress Agent, and Football Coach communicating via structured event envelopes.
5. **Working Prototype:** Live React + Express + n8n + Google Sheets end-to-end journey with real `Agent_Logs` execution evidence.
6. **Safety & Trust:** Explicit parent consent, deterministic single-use approval gate, minimal child data, parent-mediated communication, and injury escalation guardrails.
7. **Business Model:** Family subscription, tutor booking commission, and academy B2B subscriptions.
8. **Team & Ask:** Roles, mentor support, and next steps toward a mentored family pilot.
