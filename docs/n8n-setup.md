# n8n & Event Foundation Setup Guide

## 1. Golden Boots Event Envelope Contract
Every agent-to-agent and API-to-n8n message uses the same strict JSON envelope (`backend/src/events/envelope.ts`):

```json
{
  "event_id": "EVT-9F3A12B4C8D0",
  "event_name": "CONNECTIVITY_TEST",
  "created_at": "2026-12-15T18:00:00.000Z",
  "player_id": "PLR-SYN-001",
  "correlation_id": "CORR-4A10E2D8B901",
  "payload": {
    "synthetic": true
  }
}
```

- `event_id` acts as the idempotency key (`evt:<event_id>` in `Agent_Logs.output_ref`) so duplicate webhook deliveries are logged as `SKIPPED_DUPLICATE` without creating duplicate bookings, reminders, or reports.
- `correlation_id` links all downstream agent runs triggered by one parent journey.

## 2. Configure Credentials in n8n (Keep Secrets Out of Git & Exports)
Create these four credentials inside **n8n → Credentials**:

1. **Header Auth (`Golden Boots Webhook Secret`)**
   - Header Name: `x-gb-webhook-secret`
   - Header Value: exact same value as `N8N_WEBHOOK_SECRET` in your backend `.env`.
2. **Google Sheets (`Golden Boots Google Sheets`)**
   - Connect OAuth2 (or a service account) with Editor access to the private `GOLDEN_BOOTS_MASTER_DATABASE` spreadsheet.
   - Set n8n variable `GOLDEN_BOOTS_SHEET_ID`, or bind the spreadsheet ID in the imported node without committing it to `workflows/*.json`.
   - Ensure the `Football_Plans` tab has these headers in row 1: `plan_id`, `player_id`, `week_start`, `drills`, `wellbeing_tips`, `rest_notes`, `generated_at`. The football workflow uses **Append or Update Row**, matching on `plan_id`, so webhook retries update the same plan instead of duplicating it.
3. **Gmail OAuth2 (`Golden Boots Gmail`)**
   - In Google Cloud, configure an OAuth client with the redirect URL shown by n8n's Gmail OAuth credential.
   - Put the OAuth client ID and secret in the root `.env` as `GMAIL_OAUTH_CLIENT_ID` and `GMAIL_OAUTH_CLIENT_SECRET` (see `.env.example`), then enter those values in the n8n Gmail OAuth2 credential and authorize the dedicated sender account.
   - Attach that credential to **Email Weekly Plan to Parent** in `05-football-coach.json`. The workflow sends only to the parent's email in the event; never email a child.
   - The `.env` values are not automatically imported into n8n. Do not put OAuth tokens/client secrets into workflow JSON or commit `.env`.
4. **Single LLM Provider (`Golden Boots LLM`)**
   - Store `LLM_API_KEY` inside n8n's credential store (and server-side `.env` when invoked from backend). Never embed API keys in workflow JSON or frontend code.

## 3. Import & Verify Connectivity Test Workflow
1. In n8n, import [00-connectivity-test.json](file:///Users/harikrishna/Desktop/Golden%20Boot/workflows/00-connectivity-test.json).
2. Attach your **Golden Boots Webhook Secret** and **Golden Boots Google Sheets** credentials in the imported workflow nodes.
3. Activate the workflow and set `N8N_BASE_URL` and `N8N_WEBHOOK_SECRET` in your root `.env`.
4. Test live connectivity from the backend API:
   ```bash
   curl -X POST http://localhost:3001/api/agents/connectivity-test \
     -H "Content-Type: application/json" \
     -d '{"player_id":"PLR-SYN-001","target":"n8n"}'
   ```
5. Confirm:
   - HTTP `200` response with `execution_id` and `correlation_id`.
   - New `SUCCESS` row written in `Agent_Logs`.

## 4. Activate Football Plan Sheet & Email Automation
1. Import [05-football-coach.json](../workflows/05-football-coach.json).
2. Attach **Golden Boots Webhook Secret**, **Golden Boots Google Sheets**, and **Golden Boots Gmail** credentials to their nodes. Set the spreadsheet ID as described above.
3. Activate the workflow and set `N8N_BASE_URL` and `N8N_WEBHOOK_SECRET` in the backend root `.env`; `N8N_BASE_URL` must be the reachable base URL of your n8n instance.
4. Generate a plan from the parent dashboard or call `POST /api/agents/football-coach`. The backend emits `FOOTBALL_PLAN_CREATED`; n8n upserts the plan into `Football_Plans`, emails the parent, and returns success only after both steps complete.
5. Confirm there is one `Football_Plans` row for the plan ID and that the parent received the plan email. n8n delivery requires valid OAuth authorization and an active workflow.

## 5. Reusable `Agent_Logs` & Error-Handling Pattern
- Backend helper `runWithAgentLogging()` (`backend/src/events/agentLogger.ts`) automatically:
  - Checks `hasProcessedEvent()` for duplicate `event_id` deliveries (`SKIPPED_DUPLICATE`).
  - Wraps transient external calls with `withBoundedRetry()` (exponential backoff, max 3 attempts).
  - Records `SUCCESS` or sanitized `FAILED` entries in `Agent_Logs` without exposing secrets.
