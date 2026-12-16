# Golden Boots Architecture (Phase 1 Foundation)

## Overview
Golden Boots is a parent-led, five-agent AI coordination platform for young footballers (grades 6–12).

## Stack
- **Frontend (`frontend/`)**: React.js + Vite + TypeScript + Tailwind CSS (responsive web dashboard; no native mobile app).
- **Backend API (`backend/`)**: Node.js + Express + TypeScript server-side API gateway.
- **Orchestration (`workflows/`)**: n8n workflows (one per named agent + supporting approval/reminder flows).
- **Prototype Data Store**: Private Google Spreadsheet (`GOLDEN_BOOTS_MASTER_DATABASE`) with a local mock adapter (`DATA_ADAPTER=mock`) for offline development.
- **AI & Comms**: Single server-side LLM API (strict JSON schema validation) and parent-mediated Gmail via n8n.

## Event & Agent Architecture
```mermaid
flowchart LR
  P["Parent Web UI (React)"] -->|POST /api/players| API["Express API Gateway"]
  API -->|"Profile Agent"| E1["PLAYER_PROFILE_CREATED"]
  E1 -->|"Tutor Match Agent"| E2["TUTOR_OFFER_CREATED (PENDING_PARENT_APPROVAL)"]
  E1 -->|"Football Coach"| E5["FOOTBALL_PLAN_CREATED"]
  E2 -->|"Parent Approval Gate (Single-Use Token)"| E3["BOOKING_CONFIRMED"]
  E3 -->|"Class Assistant"| G1["Parent Confirmation & Reminders"]
  P -->|"POST /api/feedback"| API
  API -->|"Progress Agent"| E4["PROGRESS_REPORT_CREATED"]
```

## Security & Secret Boundary
- Browser code (`frontend/`) communicates only with `/api/*` on `backend/`.
- `N8N_WEBHOOK_SECRET`, `GOOGLE_PRIVATE_KEY`, `LLM_API_KEY`, and `GMAIL_OAUTH_CLIENT_SECRET` never leave `backend/` or n8n's credential store.
- Child safety: collect minimal synthetic fields only; parent approval is required deterministically before any booking is confirmed; no direct child messaging; no injury diagnosis or medical advice.
