import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { TESTNET } from "../src/config/networks";
import { botInputs } from "../src/games/bots";
import { RANKED } from "../src/games/registry";
import { registerTestChain, clearTestChains } from "./config";
import { setDbForTests } from "./db";
import { ensureMigrated } from "./migrate";
import { handle } from "./routes";
import { CLAIM_TYPES, claimDomain } from "./rewards";
import type { ApiRes } from "./http";

const URL_ = process.env.TEST_DATABASE_URL;
const A = 99001;
const B = 99002;

// Synthetic chains are TEST FIXTURES only. They exist so isolation can be proven without touching real chains.
const owner = privateKeyToAccount(generatePrivateKey());
const signer = privateKeyToAccount(generatePrivateKey());
const VAULT = "0x00000000000000000000000000000000000000aa" as const;

class Client {
  cookies = new Map<string, string>();
  constructor(public acct: PrivateKeyAccount) {}
  async call(method: "GET" | "POST", path: string, o: { chainId?: number; query?: Record<string, string>; body?: Record<string, unknown>; headers?: Record<string, string>; noCsrf?: boolean } = {}): Promise<ApiRes> {
    const chainId = o.chainId ?? A;
    const cookie = Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
    const res = await handle({
      method,
      path,
      query: { chainId: String(chainId), ...(o.query ?? {}) },
      headers: { host: "localhost:3001", cookie, ...(method === "POST" && !o.noCsrf ? { "x-requested-with": "gullyarc" } : {}), ...(o.headers ?? {}) },
      body: method === "POST" ? { chainId, ...(o.body ?? {}) } : {},
      ip: "203.0.113.7",
    });
    for (const c of res.cookies ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      const v = pair.slice(i + 1);
      if (v) this.cookies.set(pair.slice(0, i), v);
      else this.cookies.delete(pair.slice(0, i));
    }
    return res;
  }
  async signIn(chainId = A): Promise<ApiRes> {
    const n = await this.call("POST", "auth/nonce", { chainId, body: { address: this.acct.address } });
    const nb = n.body as { nonce: string; message: string };
    const signature = await this.acct.signMessage({ message: nb.message });
    return this.call("POST", "auth/verify", { chainId, body: { address: this.acct.address, nonce: nb.nonce, signature } });
  }
}

let admin: pg.Pool;

async function playVerified(c: Client, game: "gilli-danda" | "kanche" | "pitthu" | "lattu" | "stapu" | "kabaddi", chainId = A, difficulty = "medium", tournamentId?: string) {
  const ch = await c.call("POST", "challenge", { chainId, body: { game, difficulty, ...(tournamentId ? { tournamentId } : {}) } });
  expect(ch.status, JSON.stringify(ch.body)).toBe(200);
  const chal = ch.body as { id: string; seed: number };
  // fixture: pretend a realistic play time has elapsed
  await admin.query("UPDATE challenges SET issued_at = now() - interval '5 minutes' WHERE chain_id=$1 AND id=$2", [chainId, chal.id]);
  const inputs = botInputs(game, difficulty as "medium", chal.seed);
  const sub = await c.call("POST", "submit", { chainId, body: { challengeId: chal.id, inputs } });
  return { chal, inputs, sub };
}

describe.skipIf(!URL_)("API against real PostgreSQL (synthetic test chains)", () => {
  beforeAll(async () => {
    process.env.SESSION_SECRET = "x".repeat(48);
    admin = new pg.Pool({ connectionString: URL_, max: 4 });
    await admin.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    setDbForTests(admin as never);
    await ensureMigrated();
    for (const id of [A, B]) {
      registerTestChain({ network: { ...TESTNET, chainId: id, chainIdHex: `0x${id.toString(16)}`, name: `Test Chain ${id}` }, owner: owner.address, rewardSigner: signer.address, vault: VAULT });
    }
  });
  afterAll(async () => {
    clearTestChains();
    setDbForTests(undefined);
    await admin.end();
  });

  it("reports database and auth readiness", async () => {
    const r = await new Client(owner).call("GET", "status");
    expect(r.body).toMatchObject({ chainId: A, db: "connected", auth: "ready" });
  });

  it("rejects unknown chains and chain smuggling between query and body", async () => {
    const c = new Client(owner);
    expect((await c.call("GET", "status", { chainId: 1 })).status).toBe(400);
    const smuggle = await handle({ method: "POST", path: "challenge", query: { chainId: String(A) }, headers: { host: "localhost", "x-requested-with": "gullyarc" }, body: { chainId: B, game: "kanche", difficulty: "easy" }, ip: "1.1.1.1" });
    expect(smuggle.status).toBe(400);
    expect((smuggle.body as { code: string }).code).toBe("chain-mismatch");
  });

  it("enforces CSRF protections on state changes", async () => {
    const c = new Client(owner);
    expect((await c.call("POST", "auth/nonce", { body: { address: owner.address }, noCsrf: true })).status).toBe(403);
    expect((await c.call("POST", "auth/nonce", { body: { address: owner.address }, headers: { origin: "https://evil.example" } })).status).toBe(403);
    expect((await c.call("POST", "auth/nonce", { body: { address: owner.address }, headers: { origin: "http://localhost:3001" } })).status).toBe(200);
  });

  it("signs in with a wallet signature, rejects replays and bad signatures, and keeps sessions chain-specific", async () => {
    const p = new Client(privateKeyToAccount(generatePrivateKey()));
    const n = await p.call("POST", "auth/nonce", { body: { address: p.acct.address } });
    const nb = n.body as { nonce: string; message: string };
    expect(nb.message).toContain(`Chain ID: ${A}`);
    expect(nb.message).toContain("localhost wants you to sign in");
    const bad = await p.call("POST", "auth/verify", { body: { address: p.acct.address, nonce: nb.nonce, signature: await owner.signMessage({ message: nb.message }) } });
    expect(bad.status).toBe(401);
    // nonce is consumed even by a failed attempt: it cannot be retried
    const good = await p.call("POST", "auth/verify", { body: { address: p.acct.address, nonce: nb.nonce, signature: await p.acct.signMessage({ message: nb.message }) } });
    expect(good.status).toBe(400);
    expect((await p.signIn(A)).status).toBe(200);
    expect((await p.call("GET", "auth/me", { chainId: A })).body).toMatchObject({ address: p.acct.address.toLowerCase() });
    // the chain A session is NOT a session on chain B
    expect((await p.call("GET", "auth/me", { chainId: B })).body).toMatchObject({ address: null });
    expect((await p.call("POST", "challenge", { chainId: B, body: { game: "kanche", difficulty: "easy" } })).status).toBe(401);
  });

  it("a signature for chain A cannot sign in on chain B (cross-chain replay)", async () => {
    const p = new Client(privateKeyToAccount(generatePrivateKey()));
    const n = (await p.call("POST", "auth/nonce", { chainId: A, body: { address: p.acct.address } })).body as { nonce: string; message: string };
    const sig = await p.acct.signMessage({ message: n.message });
    const replay = await p.call("POST", "auth/verify", { chainId: B, body: { address: p.acct.address, nonce: n.nonce, signature: sig } });
    expect(replay.status).toBe(400);
  });

  it("verifies a ranked attempt by server-side replay and ignores any client score", async () => {
    const p = new Client(privateKeyToAccount(generatePrivateKey()));
    await p.signIn();
    const { chal, inputs, sub } = await playVerified(p, "gilli-danda");
    expect(sub.status, JSON.stringify(sub.body)).toBe(200);
    const body = sub.body as { status: string; score: number; rank: number };
    const expected = RANKED["gilli-danda"].replay("medium", chal.seed, inputs);
    expect(body.status).toBe("verified");
    expect(body.score).toBe(expected.score);
    expect(body.rank).toBe(1);
    // duplicate submit of the same challenge
    expect((await p.call("POST", "submit", { body: { challengeId: chal.id, inputs } })).status).toBe(409);
  });

  it("rejects tampered inputs, impossible speed and someone else's challenge", async () => {
    const p = new Client(privateKeyToAccount(generatePrivateKey()));
    const o = new Client(privateKeyToAccount(generatePrivateKey()));
    await p.signIn();
    await o.signIn();
    const ch = (await p.call("POST", "challenge", { body: { game: "lattu", difficulty: "easy" } })).body as { id: string; seed: number };
    // immediately submitting is faster than a human could play
    const fast = await p.call("POST", "submit", { body: { challengeId: ch.id, inputs: botInputs("lattu", "easy", ch.seed) } });
    expect((fast.body as { status: string; reason: string }).status).toBe("rejected");
    expect((fast.body as { reason: string }).reason).toMatch(/faster/);
    const ch2 = (await p.call("POST", "challenge", { body: { game: "stapu", difficulty: "easy" } })).body as { id: string; seed: number };
    expect((await o.call("POST", "submit", { body: { challengeId: ch2.id, inputs: [] } })).status).toBe(403);
    await admin.query("UPDATE challenges SET issued_at = now() - interval '5 minutes' WHERE chain_id=$1 AND id=$2", [A, ch2.id]);
    const tampered = await p.call("POST", "submit", { body: { challengeId: ch2.id, inputs: [{ k: "throw", aim: 9999, power: 0 }] } });
    expect((tampered.body as { status: string }).status).toBe("rejected");
    // a rejected attempt scores nothing and never reaches the leaderboard
    const lb = await p.call("GET", "leaderboard", { query: { game: "stapu", difficulty: "easy" } });
    expect((lb.body as { rows: unknown[] }).rows).toHaveLength(0);
  });

  it("keeps leaderboards separate per chain and breaks ties deterministically", async () => {
    const x = new Client(privateKeyToAccount(generatePrivateKey()));
    const y = new Client(privateKeyToAccount(generatePrivateKey()));
    await x.signIn(A); await x.signIn(B); await y.signIn(A);
    const rx = await playVerified(x, "kabaddi", A);
    await playVerified(y, "kabaddi", A);
    await playVerified(x, "pitthu", B);
    const la = (await x.call("GET", "leaderboard", { chainId: A, query: { game: "kabaddi", difficulty: "medium" } })).body as { rows: Array<{ address: string; rank: number; score: number }> };
    const lbB = (await x.call("GET", "leaderboard", { chainId: B, query: { game: "kabaddi", difficulty: "medium" } })).body as { rows: unknown[] };
    expect(la.rows.length).toBeGreaterThanOrEqual(2);
    expect(lbB.rows).toHaveLength(0); // chain B has no kabaddi record: nothing leaks from chain A
    expect(la.rows.map((r) => r.rank)).toEqual(la.rows.map((_, i) => i + 1));
    for (let i = 1; i < la.rows.length; i++) expect(la.rows[i - 1].score).toBeGreaterThanOrEqual(la.rows[i].score);
    expect(rx.sub.status).toBe(200);
    // injection attempts are harmless
    const inj = await x.call("GET", "leaderboard", { chainId: A, query: { game: "kabaddi", difficulty: "medium", search: "'; DROP TABLE matches;--" } });
    expect(inj.status).toBe(200);
    expect((await x.call("GET", "leaderboard", { chainId: A, query: { game: "kabaddi; DROP", difficulty: "medium" } })).status).toBe(400);
  });

  it("applies region scopes from self-declared profile fields only", async () => {
    const x = new Client(privateKeyToAccount(generatePrivateKey()));
    await x.signIn();
    await x.call("POST", "profile", { body: { username: `Asha_${Math.floor(Math.random() * 9999)}`, country: "IN", state: "Uttarakhand", avatar: "top" } });
    await playVerified(x, "lattu", A, "easy");
    const india = (await x.call("GET", "leaderboard", { query: { game: "lattu", difficulty: "easy", scope: "india" } })).body as { rows: Array<{ address: string; username: string; region: string }> };
    expect(india.rows.some((r) => r.address === x.acct.address.toLowerCase() && r.region?.includes("Uttarakhand"))).toBe(true);
    const state = (await x.call("GET", "leaderboard", { query: { game: "lattu", difficulty: "easy", scope: "state", region: "Kerala" } })).body as { rows: unknown[] };
    expect(state.rows).toHaveLength(0);
  });

  it("runs a free tournament: owner schedules, players register, same seed for all, finalize is deterministic and idempotent", async () => {
    const o = new Client(owner);
    await o.signIn();
    const t = await o.call("POST", "admin/tournaments", { body: { title: "Test Cup", game: "gilli-danda", difficulty: "medium", kind: "tournament", startsAt: new Date(Date.now() - 3600_000).toISOString(), endsAt: new Date(Date.now() + 3600_000).toISOString(), maxAttempts: 2 } });
    expect(t.status, JSON.stringify(t.body)).toBe(200);
    const { id, seed } = t.body as { id: string; seed: number };
    const p1 = new Client(privateKeyToAccount(generatePrivateKey()));
    const p2 = new Client(privateKeyToAccount(generatePrivateKey()));
    for (const p of [p1, p2]) await p.signIn();
    // cannot play before registering
    expect((await p1.call("POST", "challenge", { body: { game: "gilli-danda", difficulty: "medium", tournamentId: id } })).status).toBe(403);
    for (const p of [p1, p2]) expect((await p.call("POST", "tournaments/register", { body: { tournamentId: id } })).status).toBe(200);
    const r1 = await playVerified(p1, "gilli-danda", A, "medium", id);
    const r2 = await playVerified(p2, "gilli-danda", A, "medium", id);
    expect(r1.chal.seed).toBe(seed);
    expect(r2.chal.seed).toBe(seed);
    // attempts limit
    await playVerified(p1, "gilli-danda", A, "medium", id);
    expect((await p1.call("POST", "challenge", { body: { game: "gilli-danda", difficulty: "medium", tournamentId: id } })).status).toBe(409);
    // cannot finalize before it ends
    expect((await o.call("POST", "admin/tournaments/finalize", { body: { tournamentId: id } })).status).toBe(409);
    await admin.query("UPDATE tournaments SET starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' WHERE chain_id=$1 AND id=$2", [A, id]);
    const f1 = (await o.call("POST", "admin/tournaments/finalize", { body: { tournamentId: id } })).body as { resultsHash: string; winners: number; alreadyFinal: boolean };
    const f2 = (await o.call("POST", "admin/tournaments/finalize", { body: { tournamentId: id } })).body as { resultsHash: string; alreadyFinal: boolean };
    expect(f1.winners).toBe(2);
    expect(f1.alreadyFinal).toBe(false);
    expect(f2.alreadyFinal).toBe(true);
    expect(f2.resultsHash).toBe(f1.resultsHash);
    const res = (await p1.call("GET", "tournaments/results", { query: { id } })).body as { finalized: boolean; rows: Array<{ rank: number }> };
    expect(res.finalized).toBe(true);
    expect(res.rows.map((r) => r.rank)).toEqual([1, 2]);
    // the tournament does not exist on chain B
    expect((await p1.call("GET", "tournaments/results", { chainId: B, query: { id } })).status).toBe(404);
  });

  it("private rooms: same seed for friends, capped, chain-scoped, and excluded from prize tournaments", async () => {
    const host = new Client(privateKeyToAccount(generatePrivateKey()));
    const friend = new Client(privateKeyToAccount(generatePrivateKey()));
    await host.signIn(); await friend.signIn();
    const room = (await host.call("POST", "rooms", { body: { game: "lattu", difficulty: "easy" } })).body as { code: string; id: string };
    expect(room.code).toMatch(/^[A-Z2-9]{6}$/);
    const joined = (await friend.call("POST", "rooms/join", { body: { code: room.code } })).body as { id: string; entries: number };
    expect(joined.id).toBe(room.id);
    expect(joined.entries).toBe(2);
    const a = await playVerified(host, "lattu", A, "easy", room.id);
    const b = await playVerified(friend, "lattu", A, "easy", room.id);
    expect(a.chal.seed).toBe(b.chal.seed);
    const list = (await host.call("GET", "tournaments")).body as { tournaments: Array<{ id: string }> };
    expect(list.tournaments.some((t) => t.id === room.id)).toBe(false); // rooms never appear in the public tournament list
    expect((await friend.call("POST", "rooms/join", { chainId: B, body: { code: room.code } })).status).toBe(401);
    await friend.signIn(B);
    expect((await friend.call("POST", "rooms/join", { chainId: B, body: { code: room.code } })).status).toBe(404); // room codes do not exist on another chain
  });

  it("protects every admin route: non-owners and other chains get 401/403", async () => {
    const p = new Client(privateKeyToAccount(generatePrivateKey()));
    await p.signIn();
    for (const [m, path] of [["GET", "admin/overview"], ["GET", "admin/audit"], ["POST", "admin/flag"], ["POST", "admin/tournaments"], ["GET", "admin/revenue"], ["POST", "admin/allocations/sign"]] as const) {
      const r = await p.call(m, path, { body: {} });
      expect(r.status, `${m} ${path}`).toBe(403);
    }
    const anon = new Client(owner);
    expect((await anon.call("GET", "admin/overview")).status).toBe(401);
  });

  it("reward flow: allocation only after an active campaign, signature must come from the reward signer, signature only shown to its recipient", async () => {
    const o = new Client(owner);
    await o.signIn();
    const t = (await o.call("POST", "admin/tournaments", { body: { title: "Prize Cup", game: "kanche", difficulty: "easy", startsAt: new Date(Date.now() - 7200_000).toISOString(), endsAt: new Date(Date.now() + 3600_000).toISOString() } })).body as { id: string };
    const winners = [new Client(privateKeyToAccount(generatePrivateKey())), new Client(privateKeyToAccount(generatePrivateKey()))];
    for (const w of winners) {
      await w.signIn();
      await w.call("POST", "tournaments/register", { body: { tournamentId: t.id } });
      await playVerified(w, "kanche", A, "easy", t.id);
    }
    await admin.query("UPDATE tournaments SET starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' WHERE chain_id=$1 AND id=$2", [A, t.id]);
    await o.call("POST", "admin/tournaments/finalize", { body: { tournamentId: t.id } });
    const camp = await o.call("POST", "admin/campaigns", { body: { tournamentId: t.id, title: "Test prizes", split: ["4000000", "3000000"], claimDeadline: new Date(Date.now() + 7 * 86400_000).toISOString() } });
    expect(camp.status, JSON.stringify(camp.body)).toBe(200);
    const { campaignId } = camp.body as { campaignId: string };
    // not active onchain: nothing can be allocated
    expect((await o.call("POST", "admin/campaigns/allocate", { body: { campaignId } })).status).toBe(409);
    // activation must be proven by the vault itself; a made-up hash cannot activate it (no vault events on a synthetic chain)
    const fake = await o.call("POST", "admin/campaigns/activate", { body: { campaignId, txHash: `0x${"11".repeat(32)}` } });
    expect(fake.status).toBeGreaterThanOrEqual(400);
    // fixture: pretend the owner created the campaign onchain
    await admin.query("UPDATE campaigns SET status='active' WHERE chain_id=$1 AND id=$2", [A, campaignId]);
    expect(((await o.call("POST", "admin/campaigns/allocate", { body: { campaignId } })).body as { allocations: number }).allocations).toBe(2);
    expect(((await o.call("POST", "admin/campaigns/allocate", { body: { campaignId } })).body as { allocations: number }).allocations).toBe(0); // idempotent
    const pending = (await o.call("GET", "admin/pending-signatures", { query: { campaignId } })).body as { rows: Array<{ address: string; amount: string; nonce: string; expiry: string }> };
    expect(pending.rows).toHaveLength(2);
    const row = pending.rows[0];
    const message = { campaignId: campaignId as `0x${string}`, recipient: row.address as `0x${string}`, amount: BigInt(row.amount), nonce: BigInt(row.nonce), expiry: BigInt(row.expiry) };
    const domain = claimDomain({ network: { ...TESTNET, chainId: A }, owner: owner.address, rewardSigner: signer.address, vault: VAULT });
    const wrong = await owner.signTypedData({ domain, types: CLAIM_TYPES, primaryType: "Claim", message });
    expect((await o.call("POST", "admin/allocations/sign", { body: { campaignId, address: row.address, signature: wrong } })).status).toBe(403);
    const right = await signer.signTypedData({ domain, types: CLAIM_TYPES, primaryType: "Claim", message });
    expect((await o.call("POST", "admin/allocations/sign", { body: { campaignId, address: row.address, signature: right } })).status).toBe(200);
    // the winner sees the signature; the other winner and strangers never do
    const mine = winners.find((w) => w.acct.address.toLowerCase() === row.address)!;
    const other = winners.find((w) => w !== mine)!;
    const my = (await mine.call("GET", "rewards")).body as { rewards: Array<{ status: string; signature: string | null }> };
    expect(my.rewards[0]).toMatchObject({ status: "claimable", signature: right });
    const theirs = (await other.call("GET", "rewards")).body as { rewards: Array<{ signature: string | null }> };
    expect(theirs.rewards.every((r) => r.signature === null)).toBe(true);
    // a claim cannot be recorded without the vault's own Claimed event
    const claimed = await mine.call("POST", "rewards/claimed", { body: { campaignId, txHash: `0x${"22".repeat(32)}` } });
    expect(claimed.status).toBeGreaterThanOrEqual(400);
    // the same allocation does not exist on chain B
    expect(((await mine.call("GET", "rewards", { chainId: B })).status)).toBe(401);
  });

  it("emergency halt and maintenance block new ranked play, and disqualification removes a player from boards", async () => {
    const o = new Client(owner);
    await o.signIn();
    const p = new Client(privateKeyToAccount(generatePrivateKey()));
    await p.signIn();
    const flag = await o.call("POST", "admin/flag", { body: { key: "halted", value: true } });
    expect(flag.body).toMatchObject({ scope: "offchain", onchainPause: "not-sent" }); // an offchain halt never claims an onchain pause
    expect((await p.call("POST", "challenge", { body: { game: "kanche", difficulty: "easy" } })).status).toBe(503);
    await o.call("POST", "admin/flag", { body: { key: "halted", value: false } });
    await o.call("POST", "admin/flag", { body: { key: "maintenance", value: true } });
    expect((await p.call("POST", "challenge", { body: { game: "kanche", difficulty: "easy" } })).status).toBe(503);
    await o.call("POST", "admin/flag", { body: { key: "maintenance", value: false } });
    // flags are per chain
    expect((await p.signIn(B)).status).toBe(200);
    await o.call("POST", "admin/flag", { body: { key: "halted", value: true } });
    expect((await p.call("POST", "challenge", { chainId: B, body: { game: "kanche", difficulty: "easy" } })).status).toBe(200);
    await o.call("POST", "admin/flag", { body: { key: "halted", value: false } });

    const cheater = new Client(privateKeyToAccount(generatePrivateKey()));
    await cheater.signIn();
    await playVerified(cheater, "stapu", A, "easy");
    await o.call("POST", "admin/disqualify", { body: { address: cheater.acct.address, reason: "test" } });
    const lb = (await o.call("GET", "leaderboard", { query: { game: "stapu", difficulty: "easy" } })).body as { rows: Array<{ address: string }> };
    expect(lb.rows.some((r) => r.address === cheater.acct.address.toLowerCase())).toBe(false);
    expect((await cheater.call("POST", "challenge", { body: { game: "stapu", difficulty: "easy" } })).status).toBe(403);
    const audit = (await o.call("GET", "admin/audit")).body as { rows: Array<{ action: string }> };
    expect(audit.rows.map((r) => r.action)).toEqual(expect.arrayContaining(["flag.halted", "flag.maintenance", "player.disqualify"]));
  });

  it("rate limits challenge creation and caps open challenges", async () => {
    const p = new Client(privateKeyToAccount(generatePrivateKey()));
    await p.signIn();
    let last = 200;
    for (let i = 0; i < 7; i++) last = (await p.call("POST", "challenge", { body: { game: "kanche", difficulty: "easy" } })).status;
    expect(last).toBe(429);
  });

  it("profiles: unique usernames, validation, referral rules and account deletion", async () => {
    const a = new Client(privateKeyToAccount(generatePrivateKey()));
    const b = new Client(privateKeyToAccount(generatePrivateKey()));
    await a.signIn(); await b.signIn();
    const name = `Gully_${Math.floor(Math.random() * 99999)}`;
    expect((await a.call("POST", "profile", { body: { username: name } })).status).toBe(200);
    expect((await b.call("POST", "profile", { body: { username: name } })).status).toBe(409);
    expect((await b.call("POST", "profile", { body: { username: "no spaces!" } })).status).toBe(400);
    const ref = (await a.call("GET", "referral")).body as { code: string };
    expect((await a.call("POST", "referral/use", { body: { code: ref.code } })).status).toBe(400); // self-referral
    expect((await b.call("POST", "referral/use", { body: { code: ref.code } })).status).toBe(200);
    await playVerified(b, "gilli-danda");
    expect(((await a.call("GET", "referral")).body as { qualified: number; points: number })).toMatchObject({ qualified: 1, points: 20 });
    expect((await a.call("POST", "profile/delete")).status).toBe(200);
    expect(((await a.call("GET", "profile", { query: { address: a.acct.address } })).body as { profile: unknown }).profile).toBeNull();
    expect((await b.call("POST", "profile", { body: { username: name } })).status).toBe(200); // name is free again
  });

  it("revenue reports never count Testnet demonstrations as real income and neutralise CSV formulas", async () => {
    const o = new Client(owner);
    await o.signIn();
    const empty = (await o.call("GET", "admin/revenue")).body as { actual: { income: string }; hypotheticalProjections: null };
    expect(empty.actual.income).toBe("0");
    expect(empty.hypotheticalProjections).toBeNull();
    // chain fixtures are marked isRealValue=false (Testnet-like): a "real" record is refused
    expect((await o.call("POST", "admin/revenue", { body: { kind: "product-sale", amount: 5_000_000, isTest: false } })).status).toBe(400);
    expect((await o.call("POST", "admin/revenue", { body: { kind: "product-sale", amount: 5_000_000, isTest: true, note: "=HYPERLINK(\"http://x\")" } })).status).toBe(200);
    const rep = (await o.call("GET", "admin/revenue")).body as { actual: { income: string }; testDemonstrations: { income: string } };
    expect(rep.actual.income).toBe("0");
    expect(rep.testDemonstrations.income).toBe("5000000");
    const csv = await o.call("GET", "admin/revenue", { query: { format: "csv" } });
    expect(String(csv.body)).toContain("'=HYPERLINK");
  });
});
