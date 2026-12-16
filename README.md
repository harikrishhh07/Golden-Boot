# Golden Boots

A parent-led, five-agent AI coordination platform for young footballers (grades 6–12), combining deterministic scheduling and child-safety gates with AI-assisted summaries, tutor explanations, progress reporting, and weekly football guidance.

## Repository Structure

- **`frontend/`**: React.js + Vite + TypeScript + Tailwind CSS responsive web dashboard (`/` Landing, `/parent` Parent Dashboard, `/tutor` Tutor Dashboard, `/control-center` Agent Control Center). Zero secrets are ever bundled into browser code.
- **`backend/`**: Node.js + Express + TypeScript server-side API gateway with Zod env validation, role-based access control, deterministic agent workflows, Google Sheets v4 & local mock adapters, and n8n webhook authentication.
- **`workflows/`**: Exported n8n workflow JSON files (`00-connectivity-test.json` through `05-football-coach.json`), free of embedded credentials.
- **`prompts/`**: Agent system prompts, strict JSON output schemas, and vetted football drill grounding data.
- **`docs/`**:
  - [architecture.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/architecture.md)
  - [data-dictionary.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/data-dictionary.md)
  - [google-sheets-setup.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/google-sheets-setup.md)
  - [n8n-setup.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/n8n-setup.md)
  - [safety.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/safety.md)
  - [test-report.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/test-report.md)
  - [deployment-runbook.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/deployment-runbook.md)
  - [demo-and-pitch.md](file:///Users/harikrishna/Desktop/Golden%20Boot/docs/demo-and-pitch.md)
- **`sample-data/`**: Synthetic demo dataset (`synthetic-seed.json` — 6 synthetic players, 6 synthetic parents, 6 synthetic tutors, 12 availability slots).
- **`scripts/`**: Database seeding CLI (`seed.ts`).

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` (default `DATA_ADAPTER=mock` works out of the box with no external credentials).
2. Install dependencies & seed synthetic data:
   ```bash
   npm --prefix backend install && npm --prefix frontend install
   npm run seed
   ```
3. Run backend and frontend in separate terminals:
   ```bash
   # Terminal 1 — Backend API (http://localhost:3001)
   npm --prefix backend run dev

   # Terminal 2 — Frontend React App (http://localhost:5173)
   npm --prefix frontend run dev
   ```
4. Run full type checks, ESLint, production builds, and automated test suite:
   ```bash
   npm run check
   npm test
   ```

## Core API Endpoints

- `GET /api/health` — Backend & integration readiness status
- `GET /api/players`, `GET /api/players/:id`, `POST /api/players` — Registration + Profile Agent
- `GET /api/offers`, `GET /api/offers/:id`, `POST /api/offers/:id/approve`, `POST /api/offers/:id/reject` — Parent Approval Gate
- `GET /api/bookings`, `POST /api/bookings/:id/reschedule`, `POST /api/bookings/:id/cancel` — Class Assistant lifecycle
- `POST /api/feedback`, `GET /api/progress/:playerId` — Feedback & Progress Agent
- `GET /api/football/:playerId`, `POST /api/agents/football-coach` — Football Coach weekly plans
- `GET /api/tutors`, `GET /api/tutors/:tutorId/dashboard` — Role-scoped Tutor view
- `GET /api/agents/status`, `GET /api/agents/logs`, `POST /api/agents/tutor-match`, `POST /api/agents/class-assistant`, `POST /api/agents/connectivity-test`
