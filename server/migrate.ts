import { getDb } from "./db";
import { MIGRATIONS } from "./migrations.generated";

let done: Promise<void> | undefined;

/** Applies pending migrations once per process, under an advisory lock so concurrent cold starts cannot race. */
export function ensureMigrated(): Promise<void> {
  done ??= run().catch((e) => {
    done = undefined;
    throw e;
  });
  return done;
}

async function run(): Promise<void> {
  const c = await getDb().connect();
  try {
    await c.query("SELECT pg_advisory_lock(727274)");
    await c.query("CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY, name text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())");
    const applied = new Set((await c.query<{ version: number }>("SELECT version FROM schema_migrations")).rows.map((r) => r.version));
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      await c.query("BEGIN");
      try {
        await c.query(m.sql);
        await c.query("INSERT INTO schema_migrations (version, name) VALUES ($1,$2) ON CONFLICT DO NOTHING", [m.version, m.name]);
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      }
    }
  } finally {
    await c.query("SELECT pg_advisory_unlock(727274)").catch(() => undefined);
    c.release();
  }
}
