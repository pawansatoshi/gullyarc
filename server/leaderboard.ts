import { q } from "./db";
import { HttpError, int, oneOf, type ApiReq } from "./http";
import type { ServerChain } from "./config";
import { sessionFrom } from "./auth";
import { DIFFICULTIES } from "./play";
import { RANKED } from "../src/games/registry";
import type { GameId } from "../src/games/core";

export const PERIODS = ["daily", "weekly", "monthly", "seasonal", "alltime"] as const;
export const SCOPES = ["global", "country", "india", "state", "district", "community", "friends"] as const;

/** UTC period start. Seasons are calendar quarters. Never uses the viewer's local time. */
export function periodStart(period: (typeof PERIODS)[number], now = new Date()): Date {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  switch (period) {
    case "daily":
      return new Date(Date.UTC(y, m, d));
    case "weekly": {
      const dow = (now.getUTCDay() + 6) % 7; // Monday = 0
      return new Date(Date.UTC(y, m, d - dow));
    }
    case "monthly":
      return new Date(Date.UTC(y, m, 1));
    case "seasonal":
      return new Date(Date.UTC(y, Math.floor(m / 3) * 3, 1));
    case "alltime":
      return new Date(0);
  }
}

export interface Row {
  rank: number;
  address: string;
  username: string | null;
  avatar: string | null;
  region: string | null;
  score: number;
  accuracy: number;
  matches: number;
  at: string;
}

/**
 * Deterministic ranking: best verified score per player in the period, ties broken by
 * accuracy (higher), then earlier achievement time, then address. Always scoped to one chain.
 */
export async function leaderboard(req: ApiReq, chain: ServerChain): Promise<{ rows: Row[]; total: number; period: string; scope: string; periodStart: string }> {
  const chainId = chain.network.chainId;
  const game = oneOf(req.query.game, "game", Object.keys(RANKED) as GameId[]);
  const difficulty = oneOf(req.query.difficulty ?? "medium", "difficulty", DIFFICULTIES);
  const period = oneOf(req.query.period ?? "alltime", "period", PERIODS);
  const scope = oneOf(req.query.scope ?? "global", "scope", SCOPES);
  const limit = int(req.query.limit ?? "25", "limit", 1, 50);
  const offset = int(req.query.offset ?? "0", "offset", 0, 10_000);
  const region = (req.query.region ?? "").slice(0, 40);
  const search = (req.query.search ?? "").replace(/[%_]/g, "").slice(0, 20);
  const since = periodStart(period);

  const params: unknown[] = [chainId, game, difficulty, since];
  let scopeSql = "";
  if (scope === "country") {
    if (!/^[A-Za-z]{2}$/.test(region)) throw new HttpError(400, "region must be a 2-letter country code", "bad-input");
    params.push(region.toUpperCase());
    scopeSql = `AND p.country = $${params.length}`;
  } else if (scope === "india") scopeSql = "AND p.country = 'IN'";
  else if (scope === "state" || scope === "district" || scope === "community") {
    if (!region) throw new HttpError(400, "region is required for this scope", "bad-input");
    params.push(region);
    scopeSql = `AND p.${scope} = $${params.length}`;
  } else if (scope === "friends") {
    const s = sessionFrom(req, chainId);
    if (!s) throw new HttpError(401, "Sign in to see your friends' ranking.", "unauthenticated");
    params.push(s.address);
    scopeSql = `AND (m.address = $${params.length} OR m.address IN (SELECT friend FROM friends WHERE address = $${params.length}))`;
  }
  let searchSql = "";
  if (search) {
    params.push(`%${search}%`);
    searchSql = `WHERE (username ILIKE $${params.length})`;
  }
  const base = `
    WITH best AS (
      SELECT DISTINCT ON (m.address) m.address, m.score, m.accuracy, m.created_at,
             (SELECT count(*) FROM matches mm WHERE mm.chain_id = m.chain_id AND mm.address = m.address AND mm.game = m.game AND mm.difficulty = m.difficulty AND mm.status = 'verified' AND mm.created_at >= $4) AS matches
      FROM matches m
      LEFT JOIN profiles p ON p.address = m.address AND p.deleted_at IS NULL
      WHERE m.chain_id = $1 AND m.game = $2 AND m.difficulty = $3 AND m.status = 'verified' AND m.created_at >= $4
        AND NOT EXISTS (SELECT 1 FROM disqualifications d WHERE d.chain_id = m.chain_id AND d.address = m.address AND d.lifted_at IS NULL)
        ${scopeSql}
      ORDER BY m.address, m.score DESC, m.accuracy DESC, m.created_at ASC
    ), ranked AS (
      SELECT row_number() OVER (ORDER BY b.score DESC, b.accuracy DESC, b.created_at ASC, b.address ASC) AS rank,
             b.*, p.username, p.avatar, concat_ws(', ', p.district, p.state, p.country) AS region
      FROM best b LEFT JOIN profiles p ON p.address = b.address AND p.deleted_at IS NULL
    )`;
  const total = await q<{ n: string }>(`${base} SELECT count(*)::text AS n FROM ranked ${searchSql}`, params);
  const rows = await q<{ rank: string; address: string; username: string | null; avatar: string | null; region: string | null; score: number; accuracy: number; matches: string; created_at: Date }>(
    `${base} SELECT * FROM ranked ${searchSql} ORDER BY rank LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return {
    rows: rows.map((r) => ({ rank: Number(r.rank), address: r.address, username: r.username, avatar: r.avatar, region: r.region || null, score: r.score, accuracy: r.accuracy, matches: Number(r.matches), at: r.created_at.toISOString() })),
    total: Number(total[0].n),
    period,
    scope,
    periodStart: since.toISOString(),
  };
}
