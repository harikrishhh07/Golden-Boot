# Deployment & Hardening Runbook (Phase 13)

## 1. Architecture Components
1. **Frontend (`frontend/`)**: Static React + Vite SPA (`frontend/dist`) hosted on Vercel / Netlify / static CDN.
2. **Backend API (`backend/`)**: Node.js + Express (`backend/dist/server.js`) hosted on Render / Railway / Fly / HTTPS server.
3. **Orchestrator (`workflows/*.json`)**: n8n Cloud or secured HTTPS self-hosted n8n instance.
4. **Database**: Private Google Spreadsheet `GOLDEN_BOOTS_MASTER_DATABASE` shared only with the service account and authorized team members.

## 2. Production Environment Variables (`backend/` only)
Configure in your hosting secret manager (never commit `.env` or paste secrets into `frontend/` or `workflows/*.json`):

```env
NODE_ENV=production
APP_BASE_URL=https://your-frontend-domain.example.com
API_PORT=3001
APP_SESSION_SECRET=<32+ char random secret>
DATA_ADAPTER=sheets
N8N_BASE_URL=https://your-n8n-instance.example.com
N8N_WEBHOOK_SECRET=<32+ char random secret>
GOOGLE_SHEET_ID=<private-sheet-id>
GOOGLE_SERVICE_ACCOUNT_EMAIL=<service-account>@<project>.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
LLM_API_KEY=<gemini-api-key>
```

Frontend (`frontend/`) public build variable only:
```env
VITE_API_BASE_URL=https://your-backend-api-domain.example.com/api
```

## 3. Hardening Checklist
- [ ] `APP_BASE_URL` matches exact HTTPS frontend origin (enforced by CORS).
- [ ] `NODE_ENV=production` rejects default dev `APP_SESSION_SECRET`.
- [ ] `backend/src/app.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and disables `x-powered-by`.
- [ ] `frontend/dist/` contains zero occurrences of `N8N_WEBHOOK_SECRET`, `GOOGLE_PRIVATE_KEY`, or `LLM_API_KEY`.
- [ ] `GOLDEN_BOOTS_MASTER_DATABASE` sharing is **Restricted** (not "Anyone with the link").
- [ ] Synthetic data only in public demo (`npm --prefix backend run seed`).

## 4. Production Smoke Tests
```bash
curl -sS https://your-backend-api-domain.example.com/api/health
curl -sS -X POST https://your-backend-api-domain.example.com/api/agents/connectivity-test \
  -H "Content-Type: application/json" \
  -d '{"player_id":"PLR-SYN-001","target":"n8n"}'
```
Then verify on the live frontend URL:
1. Register synthetic player on **Parent Dashboard** → confirm `ACTIVE` profile + `PLAYER_PROFILE_CREATED`.
2. Run **Tutor Match** → confirm `PENDING_PARENT_APPROVAL` offer.
3. Click **Approve Trial Offer** → confirm `CONFIRMED` booking + Class Assistant delivery.
4. Submit **Post-Class Feedback** → confirm Progress Report creation.
5. Click **Generate Plan (Agent 5)** → confirm safe non-training-day drills.
6. Open **Agent Control Center** → confirm all 5 agents show `SUCCESS` and live `Agent_Logs`.

## 5. Rollback Steps
1. Revert frontend deployment to previous Vercel/CDN release.
2. Revert backend deployment to previous container/tag or temporarily switch `DATA_ADAPTER=mock` if Google Sheets quota/permissions fail.
3. Deactivate affected n8n workflow version in n8n UI and re-activate prior exported JSON from `workflows/`.
