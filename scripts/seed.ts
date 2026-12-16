import { loadEnv } from '../backend/src/config/env.js';
import { createConfiguredDb } from '../backend/src/db/index.js';
import { loadSeedFile, seedDatabase } from '../backend/src/db/seed.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const db = await createConfiguredDb(env);
  const seedData = await loadSeedFile();
  const summary = await seedDatabase(db, seedData);

  console.log(
    JSON.stringify(
      {
        adapter: db.adapter.mode,
        summary,
      },
      null,
      2,
    ),
  );
}

main().catch((err: unknown) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
