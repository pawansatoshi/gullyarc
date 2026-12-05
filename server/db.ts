import pg from "pg";

/**
 * PostgreSQL access (Neon free plan or any PostgreSQL-compatible database). The connection string
 * comes only from the DATABASE_URL environment variable. No local file database is ever used.
 */
export type Db = Pick<pg.Pool, "query"> & { connect: pg.Pool["connect"] };

let pool: pg.Pool | undefined;
let injected: Db | undefined;

export function setDbForTests(db: Db | undefined): void {
  injected = db;
}

export function dbConfigured(): boolean {
  return !!injected || !!process.env.DATABASE_URL;
}

export function getDb(): Db {
  if (injected) return injected;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  pool ??= new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: true } });
  return pool;
}

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await getDb().connect();
  try {
    await c.query("BEGIN");
    const r = await fn(c);
    await c.query("COMMIT");
    return r;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

export async function q<R extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<R[]> {
  const r = await getDb().query<R>(text, params);
  return r.rows;
}
