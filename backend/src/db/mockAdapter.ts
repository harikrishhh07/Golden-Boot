import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DataStoreError,
  DuplicateRecordError,
  RecordNotFoundError,
  type DataStoreAdapter,
} from './adapter.js';
import {
  deserializeRow,
  serializeRow,
  type SheetTabDefinition,
  type SheetTabName,
} from './sheetTabs.js';

type TabRowsMap = Partial<Record<SheetTabName, string[][]>>;

export interface MockAdapterOptions {
  snapshotFilePath?: string;
}

export class MockDataStoreAdapter implements DataStoreAdapter {
  public readonly mode = 'mock' as const;
  private readonly store = new Map<SheetTabName, string[][]>();
  private readonly snapshotFilePath: string | undefined;

  constructor(options: MockAdapterOptions = {}) {
    this.snapshotFilePath = options.snapshotFilePath;
  }

  public async loadSnapshotIfExists(): Promise<void> {
    if (!this.snapshotFilePath) return;
    try {
      const raw = await fs.readFile(this.snapshotFilePath, 'utf8');
      const parsed = JSON.parse(raw) as TabRowsMap;
      this.store.clear();
      for (const [tab, rows] of Object.entries(parsed)) {
        if (Array.isArray(rows)) {
          this.store.set(tab as SheetTabName, rows);
        }
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return;
      }
      throw new DataStoreError(
        `Failed to load mock snapshot: ${err instanceof Error ? err.message : 'Unknown error'}`,
      );
    }
  }

  private async persistSnapshot(): Promise<void> {
    if (!this.snapshotFilePath) return;
    const obj: TabRowsMap = {};
    for (const [tab, rows] of this.store.entries()) {
      obj[tab] = rows;
    }
    await fs.mkdir(path.dirname(this.snapshotFilePath), { recursive: true });
    await fs.writeFile(this.snapshotFilePath, JSON.stringify(obj, null, 2), 'utf8');
  }

  public async ensureTabs(tabs: readonly SheetTabName[]): Promise<void> {
    for (const tab of tabs) {
      if (!this.store.has(tab)) {
        this.store.set(tab, []);
      }
    }
    await this.persistSnapshot();
  }

  public listRows<T extends Record<string, unknown>>(
    def: SheetTabDefinition<T>,
  ): Promise<T[]> {
    const rawRows = this.store.get(def.name) ?? [];
    return Promise.resolve(rawRows.map((cells) => deserializeRow(def, cells)));
  }

  public async appendRow<T extends Record<string, unknown>>(
    def: SheetTabDefinition<T>,
    record: T,
  ): Promise<T> {
    const validated = def.schema.parse(record);
    const idValue = String(validated[def.idColumn]);
    const idIndex = def.columns.indexOf(def.idColumn);
    const rows = this.store.get(def.name) ?? [];

    if (rows.some((cells) => cells[idIndex] === idValue)) {
      throw new DuplicateRecordError(
        `Duplicate ${def.idColumn} "${idValue}" in ${def.name}`,
      );
    }

    const serialized = serializeRow(def, validated);
    this.store.set(def.name, [...rows, serialized]);
    await this.persistSnapshot();
    return validated;
  }

  public async updateRow<T extends Record<string, unknown>>(
    def: SheetTabDefinition<T>,
    idValue: string,
    record: T,
  ): Promise<T> {
    const validated = def.schema.parse(record);
    const idIndex = def.columns.indexOf(def.idColumn);
    const rows = this.store.get(def.name) ?? [];
    const targetIndex = rows.findIndex((cells) => cells[idIndex] === idValue);

    if (targetIndex === -1) {
      throw new RecordNotFoundError(
        `Record with ${def.idColumn} "${idValue}" not found in ${def.name}`,
      );
    }

    const updated = [...rows];
    updated[targetIndex] = serializeRow(def, validated);
    this.store.set(def.name, updated);
    await this.persistSnapshot();
    return validated;
  }

  public async clearAll(): Promise<void> {
    this.store.clear();
    await this.persistSnapshot();
  }
}
