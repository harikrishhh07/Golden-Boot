import { createApp } from './app.js';
import { env } from './config/env.js';
import { createConfiguredDb } from './db/index.js';

async function startServer(): Promise<void> {
  const db = await createConfiguredDb(env);
  const app = createApp({ db, env });

  app.listen(env.API_PORT, () => {
    console.log(
      `[golden-boots-api] listening on http://localhost:${String(env.API_PORT)} (adapter=${env.DATA_ADAPTER})`,
    );
  });
}

startServer().catch((err: unknown) => {
  console.error('[golden-boots-api] failed to start:', err instanceof Error ? err.message : err);
  process.exit(1);
});
