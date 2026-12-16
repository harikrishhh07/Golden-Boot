import type { SheetTabDefinition, SheetTabName } from './sheetTabs.js';

export class DuplicateRecordError extends Error {
  public readonly code = 'DUPLICATE_RECORD';
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = 'DuplicateRecordError';
  }
}

export class RecordNotFoundError extends Error {
  public readonly code = 'RECORD_NOT_FOUND';
  public readonly statusCode = 404;

  constructor(message: string) {
    super(message);
    this.name = 'RecordNotFoundError';
  }
}

export class DataStoreError extends Error {
  public readonly code = 'DATA_STORE_ERROR';
  public readonly statusCode = 502;

  constructor(message: string) {
    super(message);
    this.name = 'DataStoreError';
  }
}

export interface DataStoreAdapter {
  readonly mode: 'mock' | 'sheets';
  listRows<T extends Record<string, unknown>>(def: SheetTabDefinition<T>): Promise<T[]>;
  appendRow<T extends Record<string, unknown>>(def: SheetTabDefinition<T>, record: T): Promise<T>;
  updateRow<T extends Record<string, unknown>>(
    def: SheetTabDefinition<T>,
    idValue: string,
    record: T,
  ): Promise<T>;
  ensureTabs?(tabs: readonly SheetTabName[]): Promise<void>;
}
