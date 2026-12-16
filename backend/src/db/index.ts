import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppEnv } from '../config/env.js';
import type { DataStoreAdapter } from './adapter.js';
import { GoogleSheetsAdapter } from './googleSheetsAdapter.js';
import { MockDataStoreAdapter } from './mockAdapter.js';
import { createDb, type GoldenBootsDb } from './repositories.js';

export * from './adapter.js';
export * from './googleSheetsAdapter.js';
export * from './mockAdapter.js';
export * from './repositories.js';
export * from './schemas.js';
export * from './sheetTabs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_MOCK_SNAPSHOT_PATH = path.resolve(
  __dirname,
  '../../../sample-data/.mock-db.json',
);

export async function createConfiguredDb(appEnv: AppEnv): Promise<GoldenBootsDb> {
  let adapter: DataStoreAdapter;

  if (appEnv.DATA_ADAPTER === 'sheets') {
    if (
      !appEnv.GOOGLE_SHEET_ID ||
      !appEnv.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
      !appEnv.GOOGLE_PRIVATE_KEY
    ) {
      throw new Error('Google Sheets credentials are required when DATA_ADAPTER=sheets');
    }
    adapter = new GoogleSheetsAdapter({
      spreadsheetId: appEnv.GOOGLE_SHEET_ID,
      serviceAccountEmail: appEnv.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      privateKey: appEnv.GOOGLE_PRIVATE_KEY,
    });
  } else {
    const mockAdapter = new MockDataStoreAdapter({
      snapshotFilePath: DEFAULT_MOCK_SNAPSHOT_PATH,
    });
    await mockAdapter.loadSnapshotIfExists();
    adapter = mockAdapter;
  }

  return createDb(adapter);
}
