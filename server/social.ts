import { randomBytes } from "node:crypto";
import type { ServerChain } from "./config";
import { q, tx } from "./db";
import { HttpError, addr, isAddr, str } from "./http";

const AVATARS = ["marble-red", "marble-blue", "marble-green", "top", "stones", "gilli", "hop", "kabaddi"];
export const AVATAR_LIST = AVATARS;

export async function getProfile(chain: ServerChain, address: string) {
  const id = chain.network.chainId;
  const p = (await q<{ username: string | null; avatar: string | null; country: string | null; state: string | null; district: string | null; community: string | null; lang: string | null; created_at: Date; deleted_at: Date | null }>(
    "SELECT username, avatar, country, state, district, community, lang, created_at, deleted_at FROM profiles WHERE address=$1", [address]))[0];
  const stats = await q<{ game: string; best: number; matches: string; wins_top3: string }>(
    `SELECT game, max(score) AS best, count(*)::text AS matches, '0' AS wins_top3 FROM matches WHERE chain_id=$1 AND address=$2 AND status='verified' GROUP BY game ORDER BY game`, [id, address]);
  const ach = await q<{ badge: string; earned_at: Date }>("SELECT badge, earned_at FROM achievements WHERE chain_id=$1 AND address=$2 ORDER BY earned_at", [id, address]);
  const recent = await q<{ id: string; game: string; difficulty: string; score: number; accuracy: number; status: string; created_at: Date }>(
    "SELECT id, game, difficulty, score, accuracy, status, created_at FROM matches WHERE chain_id=$1 AND address=$2 ORDER BY created_at DESC LIMIT 20", [id, address]);
  const xp = stats.reduce((s, r) => s + Number(r.matches) * 10 + r.best, 0);
  return {
    address,
    profile: p && !p.deleted_at ? { username: p.username, avatar: p.avatar, country: p.country, state: p.state, district: p.district, community: p.community, lang: p.lang, since: p.created_at.toISOString() } : null,
    xp, // non-redeemable skill points derived from verified matches on THIS chain
    games: stats.map((r) => ({ game: r.game, best: r.best, matches: Number(r.matches) })),
    achievements: ach.map((a) => ({ badge: a.badge, at: a.earned_at.toISOString() })),
    recent: recent.map((m) => ({ id: m.id, game: m.game, difficulty: m.difficulty, score: m.score, accuracy: m.accuracy, status: m.status, at: m.created_at.toISOString() })),
  };
}

export async function updateProfile(address: string, b: Record<string, unknown>): Promise<{ ok: true }> {
  const username = b.username === undefined || b.username === "" ? null : String(b.username);
  if (username !== null && !/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new HttpError(400, "Username must be 3 to 20 letters, digits or underscores.", "bad-input");
  const avatar = b.avatar === undefined || b.avatar === "" ? null : String(b.avatar);
  if (avatar !== null && !AVATARS.includes(avatar)) throw new HttpError(400, "Unknown avatar.", "bad-input");
  const country = b.country ? String(b.country).toUpperCase() : null;
  if (country !== null && !/^[A-Z]{2}$/.test(country)) throw new HttpError(400, "Country must be a 2-letter code.", "bad-input");
  const clip = (v: unknown) => (v ? String(v).slice(0, 40) : null);
  try {
    await q(
      `INSERT INTO profiles (address, username, avatar, country, state, district, community, lang) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (address) DO UPDATE SET username=EXCLUDED.username, avatar=EXCLUDED.avatar, country=EXCLUDED.country, state=EXCLUDED.state,
         district=EXCLUDED.district, community=EXCLUDED.community, lang=EXCLUDED.lang, updated_at=now(), deleted_at=NULL`,
      [address, username, avatar, country, clip(b.state), clip(b.district), clip(b.community), clip(b.lang)],
    );
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "That username is taken.", "conflict");
    throw e;
  }
  return { ok: true };
}

/** Removes personal profile fields and private records. Matches stay (they are keyed by a public pseudonymous address). */
export async function deleteAccount(address: string): Promise<{ deleted: true }> {
  await tx(async (c) => {
    await c.query("UPDATE profiles SET username=NULL, avatar=NULL, country=NULL, state=NULL, district=NULL, community=NULL, lang=NULL, deleted_at=now(), updated_at=now() WHERE address=$1", [address]);
    await c.query("DELETE FROM notifications WHERE address=$1", [address]);
    await c.query("DELETE FROM friends WHERE address=$1 OR friend=$1", [address]);
    await c.query("DELETE FROM blocks WHERE blocker=$1 OR blocked=$1", [address]);
    await c.query("DELETE FROM referral_uses WHERE invitee_address=$1", [address]);
    await c.query("DELETE FROM referral_codes WHERE owner_address=$1 AND NOT EXISTS (SELECT 1 FROM referral_uses u WHERE u.code = referral_codes.code)", [address]);
  });
  return { deleted: true };
}

export async function myReferral(address: string) {
  let row = (await q<{ code: string }>("SELECT code FROM referral_codes WHERE owner_address=$1", [address]))[0];
  if (!row) {
    const code = randomBytes(5).toString("hex").toUpperCase().slice(0, 8);
    await q("INSERT INTO referral_codes (code, owner_address) VALUES ($1,$2) ON CONFLICT DO NOTHING", [code, address]);
    row = (await q<{ code: string }>("SELECT code FROM referral_codes WHERE owner_address=$1", [address]))[0];
  }
  const s = (await q<{ joined: string; qualified: string }>("SELECT count(*)::text AS joined, count(qualified_at)::text AS qualified FROM referral_uses WHERE code=$1", [row.code]))[0];
  // referral points are non-redeemable: 20 per qualified invitee (they must complete a server-verified match)
  return { code: row.code, joined: Number(s.joined), qualified: Number(s.qualified), points: Number(s.qualified) * 20 };
}

export async function useReferral(address: string, codeIn: unknown): Promise<{ ok: true }> {
  const code = str(codeIn, "code", 12).toUpperCase();
  const owner = (await q<{ owner_address: string }>("SELECT owner_address FROM referral_codes WHERE code=$1", [code]))[0];
  if (!owner) throw new HttpError(404, "Unknown invitation code.", "not-found");
  if (owner.owner_address === address) throw new HttpError(400, "You cannot use your own invitation.", "self-referral");
  const prior = await q("SELECT 1 FROM matches WHERE address=$1 LIMIT 1", [address]);
  if (prior.length) throw new HttpError(409, "Invitations only count for new players who have not played ranked yet.", "not-new");
  await q("INSERT INTO referral_uses (invitee_address, code) VALUES ($1,$2) ON CONFLICT DO NOTHING", [address, code]);
  return { ok: true };
}

export async function addFriend(address: string, friend: unknown): Promise<{ ok: true }> {
  const f = addr(friend, "friend");
  if (f === address) throw new HttpError(400, "You cannot add yourself.", "bad-input");
  const blocked = await q("SELECT 1 FROM blocks WHERE (blocker=$1 AND blocked=$2) OR (blocker=$2 AND blocked=$1)", [address, f]);
  if (blocked.length) throw new HttpError(403, "You cannot add this player.", "blocked");
  await q("INSERT INTO friends (address, friend) VALUES ($1,$2) ON CONFLICT DO NOTHING", [address, f]);
  return { ok: true };
}

export async function listFriends(address: string) {
  return q<{ friend: string; username: string | null }>("SELECT f.friend, p.username FROM friends f LEFT JOIN profiles p ON p.address=f.friend AND p.deleted_at IS NULL WHERE f.address=$1 ORDER BY f.created_at", [address]);
}

export async function blockPlayer(address: string, target: unknown): Promise<{ ok: true }> {
  const t = addr(target, "address");
  if (t === address) throw new HttpError(400, "You cannot block yourself.", "bad-input");
  await q("INSERT INTO blocks (blocker, blocked) VALUES ($1,$2) ON CONFLICT DO NOTHING", [address, t]);
  await q("DELETE FROM friends WHERE (address=$1 AND friend=$2) OR (address=$2 AND friend=$1)", [address, t]);
  return { ok: true };
}

export async function report(chain: ServerChain, reporter: string, b: Record<string, unknown>): Promise<{ ok: true }> {
  const reason = str(b.reason, "reason", 500);
  const target = b.target && isAddr(b.target) ? String(b.target).toLowerCase() : null;
  await q("INSERT INTO reports (chain_id, reporter, target, reason) VALUES ($1,$2,$3,$4)", [chain.network.chainId, reporter, target, reason]);
  return { ok: true };
}

export async function notifications(chain: ServerChain, address: string) {
  return q<{ id: string; kind: string; body: string; created_at: Date; read_at: Date | null }>("SELECT id::text, kind, body, created_at, read_at FROM notifications WHERE chain_id=$1 AND address=$2 ORDER BY created_at DESC LIMIT 50", [chain.network.chainId, address]);
}

export async function markRead(chain: ServerChain, address: string): Promise<{ ok: true }> {
  await q("UPDATE notifications SET read_at=now() WHERE chain_id=$1 AND address=$2 AND read_at IS NULL", [chain.network.chainId, address]);
  return { ok: true };
}
