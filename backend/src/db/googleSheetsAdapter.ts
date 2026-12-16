import { JWT } from 'google-auth-library';
import {
  DataStoreError,
  DuplicateRecordError,
  RecordNotFoundError,
  type DataStoreAdapter,
} from './adapter.js';
import {
  SHEET_TABS,
  deserializeRow,
  serializeRow,
  type SheetTabDefinition,
  type SheetTabName,
} from './sheetTabs.js';

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  serviceAccountEmail: string;
  privateKey: string;
  /** Short TTL cache per tab to stay within Google Sheets 60 reads/min/user quota. */
  cacheTtlMs?: number;
}

interface SpreadsheetMetadataResponse {
  sheets?: { properties?: { title?: string } }[];
}

interface SheetValuesResponse {
  values?: string[][];
}

interface SheetBatchValuesResponse {
  valueRanges?: { range?: string; values?: string[][] }[];
}

interface CachedTabRows {
  rows: unknown[];
  expiresAt: number;
}

const DEFAULT_CACHE_TTL_MS = 20_000;
const MAX_RATE_LIMIT_RETRIES = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function parseRetryDelayMs(retryAfterHeader: string | null, attempt: number): number {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 15_000);
    }
  }
  return Math.min(2000 * 2 ** attempt, 15_000);
}

export class GoogleSheetsAdapter implements DataStoreAdapter {
  public readonly mode = 'sheets' as const;
  private readonly spreadsheetId: string;
  private readonly jwtClient: JWT;
  private readonly cacheTtlMs: number;
  private readonly rowCache = new Map<SheetTabName, CachedTabRows>();
  private readonly inflightReads = new Map<SheetTabName, Promise<unknown[]>>();

  constructor(config: GoogleSheetsConfig) {
    this.spreadsheetId = config.spreadsheetId;
    this.cacheTtlMs = config.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
    this.jwtClient = new JWT({
      email: config.serviceAccountEmail,
      key: config.privateKey.replace(/\\n/g, '\n'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  }

  public clearCache(): void {
    this.rowCache.clear();
  }

  private async getAccessToken(): Promise<string> {
    try {
      const tokenRes = await this.jwtClient.getAccessToken();
      if (!tokenRes.token) {
        throw new DataStoreError('Google Sheets service account failed to yield an access token');
      }
      return tokenRes.token;
    } catch (err) {
      if (err instanceof DataStoreError) throw err;
      throw new DataStoreError(
        `Google Sheets authentication error: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    }
  }

  private async request<T>(pathSuffix: string, init?: RequestInit): Promise<T> {
    const token = await this.getAccessToken();
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(this.spreadsheetId)}${pathSuffix}`;
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
      const response = await fetch(url, {
        ...init,
        headers,
      });

      if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
        await sleep(parseRetryDelayMs(response.headers.get('retry-after'), attempt));
        continue;
      }

      if (!response.ok) {
        const errorText = await response.text();
        throw new DataStoreError(
          `Google Sheets API ${String(response.status)}: ${errorText.slice(0, 300)}`,
        );
      }

      return (await response.json()) as T;
    }

    throw new DataStoreError('Google Sheets API 429: Rate limit exceeded after retries');
  }

  public async ensureTabs(tabs: readonly SheetTabName[]): Promise<void> {
    if (tabs.length === 0) return;

    const meta = await this.request<SpreadsheetMetadataResponse>('?fields=sheets.properties.title');
    const existingTitles = new Set(
      (meta.sheets ?? [])
        .map((s) => s.properties?.title)
        .filter((title): title is string => Boolean(title)),
    );

    const missingTabs = tabs.filter((tab) => !existingTitles.has(tab));
    if (missingTabs.length > 0) {
      await this.request(':batchUpdate', {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      });
    }

    // Batch-read all header rows in a single Sheets API call instead of N sequential reads.
    const rangesQuery = tabs
      .map((tab) => `ranges=${encodeURIComponent(`${tab}!A1:Z1`)}`)
      .join('&');
    const headerBatch = await this.request<SheetBatchValuesResponse>(
      `/values:batchGet?${rangesQuery}`,
    );
    const headerUpdates: { range: string; values: string[][] }[] = [];
    for (const [index, tab] of tabs.entries()) {
      const entry = headerBatch.valueRanges?.[index];
      if (!entry?.values || entry.values.length === 0) {
        const def = SHEET_TABS[tab];
        headerUpdates.push({
          range: `${tab}!A1:Z1`,
          values: [Array.from(def.columns)],
        });
      }
    }

    if (headerUpdates.length > 0) {
      await this.request('/values:batchUpdate', {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: headerUpdates,
        }),
      });
    }
  }

  public async listRows<T extends Record<string, unknown>>(
    def: SheetTabDefinition<T>,
  ): Promise<T[]> {
    const cached = this.rowCache.get(def.name);
    if (cached && this.cacheTtlMs > 0 && Date.now() < cached.expiresAt) {
      return [...(cached.rows as T[])];
    }

    const inflight = this.inflightReads.get(def.name);
    if (inflight) {
      return [...((await inflight) as T[])];
    }

    const fetchPromise = (async () => {
      const range = encodeURIComponent(`${def.name}!A2:Z`);
      const res = await this.request<SheetValuesResponse>(`/values/${range}`);
      const rows = (res.values ?? [])
        .filter((cells) => cells.some((cell) => cell.trim() !== ''))
        .map((cells) => deserializeRow(def, cells));

      if (this.cacheTtlMs > 0) {
        this.rowCache.set(def.name, {
          rows,
          expiresAt: Date.now() + this.cacheTtlMs,
        });
      }
      return rows as unknown[];
    })();

    this.inflightReads.set(def.name, fetchPromise);
    try {
      return [...((await fetchPromise) as T[])];
    } finally {
      this.inflightReads.delete(def.name);
    }
  }

  public async appendRow<T extends Record<string, unknown>>(
    def: SheetTabDefinition<T>,
    record: T,
  ): Promise<T> {
    const validated = def.schema.parse(record);
    const idValue = String(validated[def.idColumn]);
    const existing = await this.listRows(def);

    if (existing.some((row) => String(row[def.idColumn]) === idValue)) {
      throw new DuplicateRecordError(
        `Duplicate ${def.idColumn} "${idValue}" in ${def.name}`,
      );
    }

    const range = encodeURIComponent(`${def.name}!A1`);
    await this.request(`/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
      method: 'POST',
      body: JSON.stringify({ values: [serializeRow(def, validated)] }),
    });

    if (this.cacheTtlMs > 0) {
      this.rowCache.set(def.name, {
        rows: [...existing, validated],
        expiresAt: Date.now() + this.cacheTtlMs,
      });
    }

    return validated;
  }

  public async updateRow<T extends Record<string, unknown>>(
    def: SheetTabDefinition<T>,
    idValue: string,
    record: T,
  ): Promise<T> {
    const validated = def.schema.parse(record);
    const rows = await this.listRows(def);
    const matchIndex = rows.findIndex((row) => String(row[def.idColumn]) === idValue);

    if (matchIndex === -1) {
      throw new RecordNotFoundError(
        `Record with ${def.idColumn} "${idValue}" not found in ${def.name}`,
      );
    }

    // Row 1 is header; data rows start at row 2.
    const sheetRowNumber = matchIndex + 2;
    const range = encodeURIComponent(`${def.name}!A${String(sheetRowNumber)}:Z${String(sheetRowNumber)}`);
    await this.request(`/values/${range}?valueInputOption=RAW`, {
      method: 'PUT',
      body: JSON.stringify({ values: [serializeRow(def, validated)] }),
    });

    if (this.cacheTtlMs > 0) {
      this.rowCache.set(def.name, {
        rows: rows.map((row, index) => (index === matchIndex ? validated : row)),
        expiresAt: Date.now() + this.cacheTtlMs,
      });
    }

    return validated;
  }
}
