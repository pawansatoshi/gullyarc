import { createHash, randomBytes } from "node:crypto";
import { RANKED, isGameId } from "../src/games/registry";
import type { Difficulty, GameId } from "../src/games/core";
import { CHALLENGE_TTL_SEC, type ServerChain } from "./config";
import { q, tx } from "./db";
import { HttpError, oneOf } from "./http";

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
const MAX_BODY_BYTES = 120_000;

export async function rateLimit(key: string, limit: number, windowSec: number): Promise<void> {
  const rows = await q<{ count: number }>(
    `INSERT INTO rate_limits (key, window_start, count)
     VALUES ($1, to_timestamp(floor(extract(epoch from now()) / $2) * $2), 1)
     ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
     RETURNING count`,
    [key, windowSec],
  );
  if (rows[0].count > limit) throw new HttpError(429, "Too many requests. Please slow down and try again later.", "rate-limited");
}

export async function getFlag(chainId: number, key: string): Promise<boolean> {
  const rows = await q<{ value: unknown }>("SELECT value FROM site_settings WHERE chain_id = $1 AND key = $2", [chainId, key]);
  return rows[0]?.value === true;
}

export async function assertPlayable(chain: ServerChain, address: string): Promise<void> {
  const id = chain.network.chainId;
  if (await getFlag(id, "maintenance")) throw new HttpError(503, "The site is in maintenance mode.", "maintenance");
  if (await getFlag(id, "halted")) throw new HttpError(503, "Ranked play is paused by the owner.", "halted");
  const dq = await q("SELECT 1 FROM disqualifications WHERE chain_id = $1 AND address = $2 AND lifted_at IS NULL LIMIT 1", [id, address]);
  if (dq.length) throw new HttpError(403, "This account is disqualified. Contact support to appeal.", "disqualified");
}

function randomSeed(): number {
  return randomBytes(4).readUInt32BE(0);
}

export interface ChallengeOut {
  id: string;
  seed: number;
  game: string;
  difficulty: string;
  expiresAt: string;
  rulesVersion: string;
  tournamentId?: string;
}

export async function issueChallenge(chain: ServerChain, address: string, ip: string, body: { game: unknown; difficulty: unknown; tournamentId?: unknown }): Promise<ChallengeOut> {
  const chainId = chain.network.chainId;
  const game = oneOf(body.game, "game", Object.keys(RANKED) as GameId[]);
  const difficulty = oneOf(body.difficulty, "difficulty", DIFFICULTIES);
  await assertPlayable(chain, address);
  await rateLimit(`challenge:${chainId}:${address}`, 60, 3600);
  await rateLimit(`challenge-ip:${chainId}:${ip}`, 300, 3600);
  const open = await q<{ n: string }>("SELECT count(*)::text AS n FROM challenges WHERE chain_id=$1 AND address=$2 AND used_at IS NULL AND expires_at > now()", [chainId, address]);
  if (Number(open[0].n) >= 5) throw new HttpError(429, "Finish or wait out your open challenges first.", "too-many-open");

  let seed = randomSeed();
  let tournamentId: string | null = null;
  if (body.tournamentId !== undefined) {
    const tid = typeof body.tournamentId === "string" && /^[0-9a-f-]{36}$/.test(body.tournamentId) ? body.tournamentId : null;
    if (!tid) throw new HttpError(400, "Invalid tournamentId", "bad-input");
    const t = (await q<{ game: string; difficulty: string; seed: string; starts_at: Date; ends_at: Date; status: string; max_attempts: number }>(
      "SELECT game, difficulty, seed::text, starts_at, ends_at, status, max_attempts FROM tournaments WHERE chain_id=$1 AND id=$2",
      [chainId, tid],
    ))[0];
    if (!t) throw new HttpError(404, "Tournament not found on this network.", "not-found");
    const now = Date.now();
    if (t.status !== "scheduled" || now < t.starts_at.getTime() || now > t.ends_at.getTime()) throw new HttpError(409, "This tournament is not open right now.", "closed");
    if (t.game !== game || t.difficulty !== difficulty) throw new HttpError(400, "Game or difficulty does not match the tournament.", "mismatch");
    const entry = await q("SELECT 1 FROM tournament_entries WHERE chain_id=$1 AND tournament_id=$2 AND address=$3", [chainId, tid, address]);
    if (!entry.length) throw new HttpError(403, "Register for this tournament first (it is free).", "not-registered");
    const used = await q<{ n: string }>("SELECT count(*)::text AS n FROM challenges WHERE chain_id=$1 AND tournament_id=$2 AND address=$3", [chainId, tid, address]);
    if (Number(used[0].n) >= t.max_attempts) throw new HttpError(409, "You have used all attempts for this tournament.", "attempts-used");
    seed = Number(t.seed);
    tournamentId = tid;
  }
  const expires = new Date(Date.now() + CHALLENGE_TTL_SEC * 1000);
  const rulesVersion = RANKED[game].rulesVersion;
  const rows = await q<{ id: string }>(
    `INSERT INTO challenges (chain_id, address, game, difficulty, seed, rules_version, tournament_id, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [chainId, address, game, difficulty, seed, rulesVersion, tournamentId, expires],
  );
  return { id: rows[0].id, seed, game, difficulty, expiresAt: expires.toISOString(), rulesVersion, ...(tournamentId ? { tournamentId } : {}) };
}

export interface SubmitOut {
  matchId: string;
  score: number;
  accuracy: number;
  status: "verified" | "rejected";
  rank?: number;
  reason?: string;
}

/** Canonical JSON (sorted keys) so the replay hash is stable. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

export async function submitMatch(chain: ServerChain, address: string, ip: string, body: { challengeId: unknown; inputs: unknown }): Promise<SubmitOut> {
  const chainId = chain.network.chainId;
  const cid = typeof body.challengeId === "string" && /^[0-9a-f-]{36}$/.test(body.challengeId) ? body.challengeId : null;
  if (!cid) throw new HttpError(400, "Invalid challengeId", "bad-input");
  if (!Array.isArray(body.inputs)) throw new HttpError(400, "inputs must be an array", "bad-input");
  const raw = canonical(body.inputs);
  if (raw.length > MAX_BODY_BYTES) throw new HttpError(413, "Input log too large.", "too-large");
  await assertPlayable(chain, address);
  await rateLimit(`submit:${chainId}:${address}`, 120, 3600);
  await rateLimit(`submit-ip:${chainId}:${ip}`, 400, 3600);

  return tx(async (c) => {
    const ch = (await c.query<{ id: string; address: string; game: string; difficulty: string; seed: string; rules_version: string; tournament_id: string | null; issued_at: Date; expires_at: Date; used_at: Date | null }>(
      "SELECT id, address, game, difficulty, seed::text, rules_version, tournament_id, issued_at, expires_at, used_at FROM challenges WHERE chain_id=$1 AND id=$2 FOR UPDATE",
      [chainId, cid],
    )).rows[0];
    if (!ch) throw new HttpError(404, "Challenge not found on this network.", "not-found");
    if (ch.address !== address) throw new HttpError(403, "This challenge belongs to another account.", "forbidden");
    if (ch.used_at) throw new HttpError(409, "This challenge was already submitted.", "duplicate");
    if (ch.expires_at.getTime() < Date.now()) throw new HttpError(410, "This challenge expired.", "expired");
    if (!isGameId(ch.game)) throw new HttpError(500, "Unknown game on challenge", "server");

    const engine = RANKED[ch.game];
    const durationMs = Date.now() - ch.issued_at.getTime();
    let status: "verified" | "rejected" = "verified";
    let reason: string | undefined;
    let score = 0;
    let accuracy = 0;
    try {
      const r = engine.replay(ch.difficulty as Difficulty, Number(ch.seed), body.inputs as unknown[]);
      if (!r.valid) {
        status = "rejected";
        reason = r.reason ?? "invalid inputs";
      } else {
        score = r.score;
        accuracy = r.accuracy;
        if (ch.rules_version !== r.rulesVersion) {
          status = "rejected";
          reason = "rules version changed";
        } else if (score > engine.maxScore) {
          status = "rejected";
          reason = "score above the possible maximum";
        } else if (durationMs < engine.minDurationSec * 1000) {
          status = "rejected";
          reason = "attempt finished faster than a human could play it";
        }
      }
    } catch {
      status = "rejected";
      reason = "inputs could not be replayed";
    }
    if (status === "rejected") {
      score = 0;
      accuracy = 0;
    }
    const hash = createHash("sha256").update(`${ch.game}|${ch.difficulty}|${ch.seed}|${raw}`).digest("hex");
    const m = (await c.query<{ id: string }>(
      `INSERT INTO matches (chain_id, challenge_id, address, game, difficulty, rules_version, seed, inputs, score, accuracy, replay_hash, status, reject_reason, tournament_id, duration_ms)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15) RETURNING id`,
      [chainId, cid, address, ch.game, ch.difficulty, ch.rules_version, ch.seed, raw, score, accuracy, hash, status, reason ?? null, ch.tournament_id, Math.min(durationMs, 2_000_000_000)],
    )).rows[0];
    await c.query("UPDATE challenges SET used_at = now() WHERE chain_id=$1 AND id=$2", [chainId, cid]);
    let rank: number | undefined;
    if (status === "verified") {
      const better = await c.query<{ n: string }>(
        `SELECT count(DISTINCT address)::text AS n FROM matches
         WHERE chain_id=$1 AND game=$2 AND difficulty=$3 AND status='verified' AND (score > $4 OR (score = $4 AND accuracy > $5))`,
        [chainId, ch.game, ch.difficulty, score, accuracy],
      );
      rank = Number(better.rows[0].n) + 1;
      await c.query("INSERT INTO achievements (chain_id, address, badge) VALUES ($1,$2,'first-verified-match') ON CONFLICT DO NOTHING", [chainId, address]);
      if (score >= engine.maxScore * 0.6) await c.query("INSERT INTO achievements (chain_id, address, badge) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [chainId, address, `master-${ch.game}`]);
      await c.query("UPDATE referral_uses SET qualified_at = now() WHERE invitee_address=$1 AND qualified_at IS NULL", [address]);
    }
    return { matchId: m.id, score, accuracy, status, ...(rank ? { rank } : {}), ...(reason ? { reason } : {}) };
  });
}
