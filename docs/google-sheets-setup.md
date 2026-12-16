# Google Cloud & Private Google Sheets Setup

Golden Boots uses one private Google Spreadsheet named **`GOLDEN_BOOTS_MASTER_DATABASE`** as its prototype database. For offline or local development, `DATA_ADAPTER=mock` uses the in-memory/snapshot mock adapter without requiring Google Cloud credentials.

## 1. Create a Google Cloud Project & Enable Sheets API
1. Open Google Cloud Console and create (or select) a dedicated project, e.g. `golden-boots-prototype`.
2. Navigate to **APIs & Services → Library**, search for **Google Sheets API**, and click **Enable**.

## 2. Create a Service Account
1. Navigate to **IAM & Admin → Service Accounts → Create Service Account**.
2. Name it `golden-boots-sheets-writer`.
3. Grant no broad project-wide IAM roles; spreadsheet access is granted strictly per-sheet below.
4. Open the created service account → **Keys → Add Key → Create new key (JSON)** and store the downloaded JSON outside the repository (never commit it to Git).

## 3. Create & Lock Down `GOLDEN_BOOTS_MASTER_DATABASE`
1. Create a new Google Spreadsheet titled **`GOLDEN_BOOTS_MASTER_DATABASE`**.
2. Keep the spreadsheet **Restricted** (do not enable "Anyone with the link").
3. Share the spreadsheet **only** with:
   - Authorized team members (Editor/Viewer as needed).
   - The service account email (`GOOGLE_SERVICE_ACCOUNT_EMAIL`) as **Editor**.
4. Copy the spreadsheet ID from the URL (`https://docs.google.com/spreadsheets/d/<GOOGLE_SHEET_ID>/edit`).

## 4. Configure Server-Side Environment Variables
Set these in your root `.env` (for local dev) or hosting secret manager (for production):

```env
DATA_ADAPTER=sheets
GOOGLE_SHEET_ID=your_sheet_id_here
GOOGLE_SERVICE_ACCOUNT_EMAIL=golden-boots-sheets-writer@your-project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

> **Security Rule:** Never expose `GOOGLE_SERVICE_ACCOUNT_EMAIL` or `GOOGLE_PRIVATE_KEY` in `frontend/` (`VITE_*` variables) or exported n8n workflow JSON files.

## 5. Initialize Tabs & Seed Synthetic Data
Run the seed script from the repository root:

```bash
npm --prefix backend run seed
```

This creates all 10 required tabs if missing, writes header rows, and seeds the 6 synthetic players and 6 synthetic tutors from `sample-data/synthetic-seed.json`.
