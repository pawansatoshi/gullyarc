import { createHash, randomBytes } from "node:crypto";
import { RANKED } from "../src/games/registry";
import type { GameId } from "../src/games/core";
import type { ServerChain } from "./config";
import { q, tx } from "./db";
import { HttpError, int, oneOf, str } from "./http";
import { DIFFICULTIES, canonical } from "./play";

export const KINDS = ["daily", "weekly", "monthly", "seasonal", "tournament"] as const;

export interface TournamentRow {
  id: string;
  slug: string;
  title: string;
  game: string;
  difficulty: string;
  kind: string;
  startsAt: string;
  endsAt: string;
  status: "upcoming" | "live" | "closed" | "finalized" | "cancelled";
  maxAttempts: number;
  entries: number;
  rulesVersion: string;
  registered?: boolean;
}

function phase(status: string, starts: Date, ends: Date, now = Date.now()): TournamentRow["status"] {
  if (status === "cancelled") return "cancelled";
  if (status === "finalized") return "finalized";
  if (now < starts.getTime()) return "upcoming";
  if (now <= ends.getTime()) return "live";
  return "closed";
}

export async function listTournaments(chain: ServerChain, address?: string): Promise<TournamentRow[]> {
  const rows = await q<{ id: string; slug: string; title: string; game: string; difficulty: string; kind: string; starts_at: Date; ends_at: Date; status: string; max_attempts: number; rules_version: string; entries: string; registered: boolean }>(
    `SELECT t.id, t.slug, t.title, t.game, t.difficulty, t.kind, t.starts_at, t.ends_at, t.status, t.max_attempts, t.rules_version,
            (SELECT count(*)::text FROM tournament_entries e WHERE e.chain_id = t.chain_id AND e.tournament_id = t.id) AS entries,
            ${address ? "EXISTS (SELECT 1 FROM tournament_entries e WHERE e.chain_id = t.chain_id AND e.tournament_id = t.id AND e.address = $2)" : "false"} AS registered
     FROM tournaments t WHERE t.chain_id = $1 AND t.kind <> 'room' AND t.ends_at > now() - interval '30 days' ORDER BY t.starts_at DESC LIMIT 100`,
    address ? [chain.network.chainId, address] : [chain.network.chainId],
  );
  return rows.map((r) => ({
    id: r.id, slug: r.slug, title: r.title, game: r.game, difficulty: r.difficulty, kind: r.kind,
    startsAt: r.starts_at.toISOString(), endsAt: r.ends_at.toISOString(), status: phase(r.status, r.starts_at, r.ends_at),
    maxAttempts: r.max_attempts, entries: Number(r.entries), rulesVersion: r.rules_version, registered: r.registered,
  }));
}

export async function createTournament(chain: ServerChain, actor: string, b: Record<string, unknown>): Promise<{ id: string; seed: number }> {
  const game = oneOf(b.game, "game", Object.keys(RANKED) as GameId[]);
  const difficulty = oneOf(b.difficulty, "difficulty", DIFFICULTIES);
  const kind = oneOf(b.kind ?? "tournament", "kind", KINDS);
  const title = str(b.title, "title", 80);
  const starts = new Date(str(b.startsAt, "startsAt", 40));
  const ends = new Date(str(b.endsAt, "endsAt", 40));
  if (Number.isNaN(starts.getTime()) || Number.isNaN(ends.getTime()) || starts >= ends) throw new HttpError(400, "Invalid schedule (times are UTC, start must be before end).", "bad-input");
  const maxAttempts = int(b.maxAttempts ?? 3, "maxAttempts", 1, 10);
  const seed = randomBytes(4).readUInt32BE(0);
  const slug = `${kind}-${game}-${starts.toISOString().slice(0, 10)}-${randomBytes(2).toString("hex")}`;
  const rows = await q<{ id: string }>(
    `INSERT INTO tournaments (chain_id, slug, title, game, difficulty, seed, rules_version, kind, starts_at, ends_at, max_attempts, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [chain.network.chainId, slug, title, game, difficulty, seed, RANKED[game].rulesVersion, kind, starts, ends, maxAttempts, actor],
  );
  return { id: rows[0].id, seed };
}

export async function register(chain: ServerChain, address: string, tournamentId: unknown): Promise<{ registered: true }> {
  const id = typeof tournamentId === "string" && /^[0-9a-f-]{36}$/.test(tournamentId) ? tournamentId : null;
  if (!id) throw new HttpError(400, "Invalid tournament id", "bad-input");
  const t = (await q<{ status: string; ends_at: Date }>("SELECT status, ends_at FROM tournaments WHERE chain_id=$1 AND id=$2", [chain.network.chainId, id]))[0];
  if (!t) throw new HttpError(404, "Tournament not found on this network.", "not-found");
  if (t.status !== "scheduled" || t.ends_at.getTime() < Date.now()) throw new HttpError(409, "Registration is closed.", "closed");
  await q("INSERT INTO tournament_entries (chain_id, tournament_id, address) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [chain.network.chainId, id, address]);
  return { registered: true };
}

/** Best verified match per entered player, deterministic tie-breaks: score, accuracy, earlier time, address. */
export async function standings(chain: ServerChain, tournamentId: string): Promise<Array<{ rank: number; address: string; username: string | null; score: number; accuracy: number; matchId: string }>> {
  const full = await q<{ address: string; username: string | null; score: number; accuracy: number; match_id: string; created_at: Date }>(
    `SELECT * FROM (SELECT DISTINCT ON (m.address) m.address, p.username, m.score, m.accuracy, m.id AS match_id, m.created_at
       FROM matches m JOIN tournament_entries e ON e.chain_id = m.chain_id AND e.tournament_id = m.tournament_id AND e.address = m.address
       LEFT JOIN profiles p ON p.address = m.address AND p.deleted_at IS NULL
       WHERE m.chain_id = $1 AND m.tournament_id = $2 AND m.status = 'verified'
         AND NOT EXISTS (SELECT 1 FROM disqualifications d WHERE d.chain_id = m.chain_id AND d.address = m.address AND d.lifted_at IS NULL)
       ORDER BY m.address, m.score DESC, m.accuracy DESC, m.created_at ASC) best
     ORDER BY score DESC, accuracy DESC, created_at ASC, address ASC`,
    [chain.network.chainId, tournamentId],
  );
  return full.map((r, i) => ({ rank: i + 1, address: r.address, username: r.username, score: r.score, accuracy: r.accuracy, matchId: r.match_id }));
}

export async function results(chain: ServerChain, tournamentId: string): Promise<{ finalized: boolean; rows: Awaited<ReturnType<typeof standings>>; resultsHash?: string }> {
  const t = (await q<{ status: string; results_hash: string | null }>("SELECT status, results_hash FROM tournaments WHERE chain_id=$1 AND id=$2", [chain.network.chainId, tournamentId]))[0];
  if (!t) throw new HttpError(404, "Tournament not found on this network.", "not-found");
  if (t.status === "finalized") {
    const rows = await q<{ rank: number; address: string; username: string | null; score: number; accuracy: number; match_id: string }>(
      `SELECT r.rank, r.address, p.username, r.score, r.accuracy, r.match_id FROM tournament_results r
       LEFT JOIN profiles p ON p.address = r.address AND p.deleted_at IS NULL WHERE r.chain_id=$1 AND r.tournament_id=$2 ORDER BY r.rank`,
      [chain.network.chainId, tournamentId],
    );
    return { finalized: true, rows: rows.map((r) => ({ rank: r.rank, address: r.address, username: r.username, score: r.score, accuracy: r.accuracy, matchId: r.match_id })), resultsHash: t.results_hash ?? undefined };
  }
  return { finalized: false, rows: await standings(chain, tournamentId) };
}

/** Deterministic, idempotent finalization after the end time. Re-running returns the stored result. */
export async function finalize(chain: ServerChain, actor: string, tournamentId: string): Promise<{ resultsHash: string; winners: number; alreadyFinal: boolean }> {
  return tx(async (c) => {
    const t = (await c.query<{ status: string; ends_at: Date; results_hash: string | null }>("SELECT status, ends_at, results_hash FROM tournaments WHERE chain_id=$1 AND id=$2 FOR UPDATE", [chain.network.chainId, tournamentId])).rows[0];
    if (!t) throw new HttpError(404, "Tournament not found on this network.", "not-found");
    if (t.status === "finalized") {
      const n = await c.query<{ n: string }>("SELECT count(*)::text AS n FROM tournament_results WHERE chain_id=$1 AND tournament_id=$2", [chain.network.chainId, tournamentId]);
      return { resultsHash: t.results_hash ?? "", winners: Number(n.rows[0].n), alreadyFinal: true };
    }
    if (t.status === "cancelled") throw new HttpError(409, "Tournament was cancelled.", "cancelled");
    if (t.ends_at.getTime() > Date.now()) throw new HttpError(409, "Tournament has not ended yet.", "not-ended");
    const full = await c.query<{ address: string; score: number; accuracy: number; match_id: string }>(
      `SELECT * FROM (SELECT DISTINCT ON (m.address) m.address, m.score, m.accuracy, m.id AS match_id, m.created_at
         FROM matches m JOIN tournament_entries e ON e.chain_id = m.chain_id AND e.tournament_id = m.tournament_id AND e.address = m.address
         WHERE m.chain_id = $1 AND m.tournament_id = $2 AND m.status = 'verified'
           AND NOT EXISTS (SELECT 1 FROM disqualifications d WHERE d.chain_id = m.chain_id AND d.address = m.address AND d.lifted_at IS NULL)
         ORDER BY m.address, m.score DESC, m.accuracy DESC, m.created_at ASC) best
       ORDER BY score DESC, accuracy DESC, created_at ASC, address ASC LIMIT 100`,
      [chain.network.chainId, tournamentId],
    );
    let rank = 1;
    for (const r of full.rows) {
      await c.query("INSERT INTO tournament_results (chain_id, tournament_id, rank, address, match_id, score, accuracy) VALUES ($1,$2,$3,$4,$5,$6,$7)", [chain.network.chainId, tournamentId, rank, r.address, r.match_id, r.score, r.accuracy]);
      if (rank <= 3) await c.query("INSERT INTO achievements (chain_id, address, badge) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [chain.network.chainId, r.address, `podium-${rank}`]);
      await c.query("INSERT INTO notifications (chain_id, address, kind, body) VALUES ($1,$2,'tournament-result',$3)", [chain.network.chainId, r.address, `Tournament finalized: you placed #${rank} with ${r.score} points.`]);
      rank++;
    }
    const hash = createHash("sha256").update(canonical(full.rows.map((r, i) => [i + 1, r.address, r.score, r.accuracy]))).digest("hex");
    await c.query("UPDATE tournaments SET status='finalized', finalized_at=now(), results_hash=$3 WHERE chain_id=$1 AND id=$2", [chain.network.chainId, tournamentId, hash]);
    await c.query("INSERT INTO admin_audit (chain_id, actor, action, detail) VALUES ($1,$2,'tournament.finalize',$3::jsonb)", [chain.network.chainId, actor, JSON.stringify({ tournamentId, hash, winners: full.rows.length })]);
    return { resultsHash: hash, winners: full.rows.length, alreadyFinal: false };
  });
}

export async function cancel(chain: ServerChain, actor: string, tournamentId: string): Promise<void> {
  const r = await q("UPDATE tournaments SET status='cancelled' WHERE chain_id=$1 AND id=$2 AND status='scheduled' RETURNING id", [chain.network.chainId, tournamentId]);
  if (!r.length) throw new HttpError(409, "Only a scheduled tournament can be cancelled.", "bad-state");
  await q("INSERT INTO admin_audit (chain_id, actor, action, detail) VALUES ($1,$2,'tournament.cancel',$3::jsonb)", [chain.network.chainId, actor, JSON.stringify({ tournamentId })]);
}

/** Deterministic daily challenge for a game: same seed for everyone on this chain, UTC day boundaries. */
export async function ensureDaily(chain: ServerChain, game: string, now = new Date()): Promise<TournamentRow> {
  const g = oneOf(game, "game", Object.keys(RANKED) as GameId[]);
  const day = now.toISOString().slice(0, 10);
  const slug = `daily-${g}-${day}`;
  const start = new Date(`${day}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  const seed = createHash("sha256").update(`${chain.network.chainId}|${slug}|gullyarc-daily`).digest().readUInt32BE(0);
  await q(
    `INSERT INTO tournaments (chain_id, slug, title, game, difficulty, seed, rules_version, kind, starts_at, ends_at, max_attempts, created_by)
     VALUES ($1,$2,$3,$4,'medium',$5,$6,'daily',$7,$8,3,'system') ON CONFLICT (chain_id, slug) DO NOTHING`,
    [chain.network.chainId, slug, `Daily challenge ${day}`, g, seed, RANKED[g].rulesVersion, start, end],
  );
  const row = (await listTournaments(chain)).find((t) => t.slug === slug);
  if (!row) throw new HttpError(500, "Could not create the daily challenge.", "server");
  return row;
}

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const roomCode = () => Array.from(randomBytes(6), (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join("");

/** Private room: a free, short-lived, same-seed challenge between friends. No prizes, no campaigns. */
export async function createRoom(chain: ServerChain, address: string, b: Record<string, unknown>): Promise<{ code: string; id: string }> {
  const game = oneOf(b.game, "game", Object.keys(RANKED) as GameId[]);
  const difficulty = oneOf(b.difficulty, "difficulty", DIFFICULTIES);
  const open = await q<{ n: string }>("SELECT count(*)::text AS n FROM tournaments WHERE chain_id=$1 AND kind='room' AND created_by=$2 AND ends_at > now() AND status='scheduled'", [chain.network.chainId, address]);
  if (Number(open[0].n) >= 3) throw new HttpError(429, "You already have 3 open rooms.", "too-many-rooms");
  const code = roomCode();
  const now = new Date();
  const seed = randomBytes(4).readUInt32BE(0);
  const rows = await q<{ id: string }>(
    `INSERT INTO tournaments (chain_id, slug, title, game, difficulty, seed, rules_version, kind, starts_at, ends_at, max_attempts, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'room',$8,$9,2,$10) RETURNING id`,
    [chain.network.chainId, `room-${code}`, `Private room ${code}`, game, difficulty, seed, RANKED[game].rulesVersion, now, new Date(now.getTime() + 24 * 3600 * 1000), address],
  );
  await q("INSERT INTO tournament_entries (chain_id, tournament_id, address) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [chain.network.chainId, rows[0].id, address]);
  return { code, id: rows[0].id };
}

export async function joinRoom(chain: ServerChain, address: string, codeIn: unknown): Promise<TournamentRow> {
  const code = str(codeIn, "code", 8).toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new HttpError(400, "Invalid room code", "bad-input");
  const t = (await q<{ id: string; ends_at: Date; status: string; created_by: string }>("SELECT id, ends_at, status, created_by FROM tournaments WHERE chain_id=$1 AND slug=$2 AND kind='room'", [chain.network.chainId, `room-${code}`]))[0];
  if (!t) throw new HttpError(404, "Room not found on this network.", "not-found");
  if (t.status !== "scheduled" || t.ends_at.getTime() < Date.now()) throw new HttpError(409, "This room has closed.", "closed");
  const blocked = await q("SELECT 1 FROM blocks WHERE (blocker=$1 AND blocked=$2) OR (blocker=$2 AND blocked=$1)", [address, t.created_by]);
  if (blocked.length) throw new HttpError(403, "You cannot join this room.", "blocked");
  const n = await q<{ n: string }>("SELECT count(*)::text AS n FROM tournament_entries WHERE chain_id=$1 AND tournament_id=$2", [chain.network.chainId, t.id]);
  if (Number(n[0].n) >= 8) throw new HttpError(409, "This room is full (8 players).", "full");
  await q("INSERT INTO tournament_entries (chain_id, tournament_id, address) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [chain.network.chainId, t.id, address]);
  const row = (await q<{ id: string; slug: string; title: string; game: string; difficulty: string; kind: string; starts_at: Date; ends_at: Date; status: string; max_attempts: number; rules_version: string; entries: string }>(
    `SELECT t.id, t.slug, t.title, t.game, t.difficulty, t.kind, t.starts_at, t.ends_at, t.status, t.max_attempts, t.rules_version, (SELECT count(*)::text FROM tournament_entries e WHERE e.chain_id=t.chain_id AND e.tournament_id=t.id) AS entries
     FROM tournaments t WHERE t.chain_id=$1 AND t.id=$2`, [chain.network.chainId, t.id]))[0];
  return { id: row.id, slug: row.slug, title: row.title, game: row.game, difficulty: row.difficulty, kind: row.kind, startsAt: row.starts_at.toISOString(), endsAt: row.ends_at.toISOString(), status: phase(row.status, row.starts_at, row.ends_at), maxAttempts: row.max_attempts, entries: Number(row.entries), rulesVersion: row.rules_version, registered: true };
}
