import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { DuplicateRecordError } from './adapter.js';
import type { GoldenBootsDb } from './repositories.js';
import {
  parentRecordSchema,
  playerRecordSchema,
  tutorAvailabilityRecordSchema,
  tutorRecordSchema,
} from './schemas.js';
import { SHEET_TABS, type SheetTabName } from './sheetTabs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_SEED_FILE_PATH = path.resolve(
  __dirname,
  '../../../sample-data/synthetic-seed.json',
);

export const syntheticSeedFileSchema = z.object({
  parents: z.array(parentRecordSchema).min(1),
  players: z.array(playerRecordSchema).min(1),
  tutors: z.array(tutorRecordSchema).min(1),
  tutor_availability: z.array(tutorAvailabilityRecordSchema).min(1),
});

export type SyntheticSeedFile = z.infer<typeof syntheticSeedFileSchema>;

export interface SeedSummary {
  inserted: Record<string, number>;
  skippedDuplicates: Record<string, number>;
}

export async function loadSeedFile(
  filePath: string = DEFAULT_SEED_FILE_PATH,
): Promise<SyntheticSeedFile> {
  const raw = await fs.readFile(filePath, 'utf8');
  return syntheticSeedFileSchema.parse(JSON.parse(raw) as unknown);
}

async function seedCollection<T>(
  label: string,
  items: readonly T[],
  insertFn: (item: T) => Promise<T>,
  summary: SeedSummary,
): Promise<void> {
  let insertedCount = 0;
  let skippedCount = 0;

  for (const item of items) {
    try {
      await insertFn(item);
      insertedCount += 1;
    } catch (err) {
      if (err instanceof DuplicateRecordError) {
        skippedCount += 1;
      } else {
        throw err;
      }
    }
  }

  summary.inserted[label] = insertedCount;
  summary.skippedDuplicates[label] = skippedCount;
}

export async function seedDatabase(
  db: GoldenBootsDb,
  seedData: SyntheticSeedFile,
): Promise<SeedSummary> {
  const allTabs = Object.keys(SHEET_TABS) as SheetTabName[];
  if (db.adapter.ensureTabs) {
    await db.adapter.ensureTabs(allTabs);
  }

  const summary: SeedSummary = {
    inserted: {},
    skippedDuplicates: {},
  };

  await seedCollection('Parents', seedData.parents, (r) => db.parents.create(r), summary);
  await seedCollection('Players', seedData.players, (r) => db.players.create(r), summary);
  await seedCollection('Tutors', seedData.tutors, (r) => db.tutors.create(r), summary);
  await seedCollection(
    'Tutor_Availability',
    seedData.tutor_availability,
    (r) => db.tutorAvailability.create(r),
    summary,
  );

  return summary;
}
