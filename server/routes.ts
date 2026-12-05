import { addr, HttpError, ok, str, type ApiReq, type ApiRes } from "./http";
import { assertCsrf, chainFromReq, clearCookie, hostOf, issueNonce, requireAdmin, requireSession, sessionFrom, verifySignIn } from "./auth";
import { dbConfigured, q } from "./db";
import { sessionSecret } from "./config";
import { getFlag, issueChallenge, submitMatch } from "./play";
import { leaderboard } from "./leaderboard";
import * as T from "./tournaments";
import * as R from "./rewards";
import * as S from "./social";
import * as A from "./admin";
import { RANKED } from "../src/games/registry";
import { getSocial } from "./admin";

type Handler = (req: ApiReq) => Promise<ApiRes>;

const NO_STORE = { "cache-control": "no-store" };

const routes: Record<string, Handler> = {
  "GET health": async () => {
    let db: "connected" | "not-configured" | "error" = "not-configured";
    if (dbConfigured()) {
      try { await q("SELECT 1"); db = "connected"; } catch { db = "error"; }
    }
    const auth = sessionSecret() ? "ready" : "not-configured";
    const ready = db === "connected" && auth === "ready";
    return { status: ready ? 200 : 503, body: { status: ready ? "healthy" : "degraded", db, auth }, headers: NO_STORE };
  },
  "GET status": async (req) => {
    const chain = chainFromReq(req);
    let db: "connected" | "not-configured" | "error" = "not-configured";
    let maintenance = false;
    let halted = false;
    if (dbConfigured()) {
      try {
        await q("SELECT 1");
        db = "connected";
        maintenance = await getFlag(chain.network.chainId, "maintenance");
        halted = await getFlag(chain.network.chainId, "halted");
      } catch {
        db = "error";
      }
    }
    return ok({ chainId: chain.network.chainId, db, auth: sessionSecret() ? "ready" : "not-configured", rewardSigner: "address-only", maintenance, halted, time: new Date().toISOString() }, { headers: NO_STORE });
  },

  "POST auth/nonce": async (req) => {
    const chain = chainFromReq(req);
    if (!sessionSecret()) throw new HttpError(503, "Session signing is not configured by the owner.", "auth-not-configured");
    const address = addr((req.body as Record<string, unknown>).address);
    await (await import("./play")).rateLimit(`nonce:${req.ip}`, 60, 3600);
    return ok(await issueNonce(req, chain, address), { headers: NO_STORE });
  },

  "POST auth/verify": async (req) => {
    const chain = chainFromReq(req);
    const b = req.body as Record<string, unknown>;
    const { session, cookie } = await verifySignIn(req, chain, addr(b.address), str(b.nonce, "nonce", 64), str(b.signature, "signature", 400));
    await q("INSERT INTO profiles (address) VALUES ($1) ON CONFLICT DO NOTHING", [session.address]);
    return ok({ address: session.address, admin: session.admin, expiresAt: new Date(session.expires).toISOString() }, { cookies: [cookie], headers: NO_STORE });
  },

  "GET auth/me": async (req) => {
    const chain = chainFromReq(req);
    const s = sessionFrom(req, chain.network.chainId);
    return ok({ address: s?.address ?? null, admin: s?.admin ?? false }, { headers: NO_STORE });
  },

  "POST auth/logout": async (req) => {
    const chain = chainFromReq(req);
    const secure = hostOf(req) !== "localhost" && hostOf(req) !== "127.0.0.1";
    return ok({ ok: true }, { cookies: [clearCookie(chain.network.chainId, secure)] });
  },

  "POST challenge": async (req) => {
    const chain = chainFromReq(req);
    const s = requireSession(req, chain.network.chainId);
    return ok(await issueChallenge(chain, s.address, req.ip, req.body as { game: unknown; difficulty: unknown; tournamentId?: unknown }), { headers: NO_STORE });
  },

  "POST submit": async (req) => {
    const chain = chainFromReq(req);
    const s = requireSession(req, chain.network.chainId);
    return ok(await submitMatch(chain, s.address, req.ip, req.body as { challengeId: unknown; inputs: unknown }), { headers: NO_STORE });
  },

  "GET leaderboard": async (req) => ok(await leaderboard(req, chainFromReq(req)), { headers: { "cache-control": "public, max-age=10, s-maxage=10" } }),

  "GET tournaments": async (req) => {
    const chain = chainFromReq(req);
    const s = sessionFrom(req, chain.network.chainId);
    return ok({ tournaments: await T.listTournaments(chain, s?.address) }, { headers: NO_STORE });
  },
  "POST tournaments/register": async (req) => {
    const chain = chainFromReq(req);
    const s = requireSession(req, chain.network.chainId);
    return ok(await T.register(chain, s.address, (req.body as Record<string, unknown>).tournamentId));
  },
  "GET tournaments/results": async (req) => ok(await T.results(chainFromReq(req), str(req.query.id, "id", 40)), { headers: { "cache-control": "public, max-age=10" } }),
  "POST rooms": async (req) => {
    const chain = chainFromReq(req);
    const s = requireSession(req, chain.network.chainId);
    await (await import("./play")).rateLimit(`rooms:${chain.network.chainId}:${s.address}`, 10, 86400);
    return ok(await T.createRoom(chain, s.address, req.body as Record<string, unknown>));
  },
  "POST rooms/join": async (req) => {
    const chain = chainFromReq(req);
    return ok(await T.joinRoom(chain, requireSession(req, chain.network.chainId).address, (req.body as Record<string, unknown>).code));
  },
  "GET daily": async (req) => {
    const chain = chainFromReq(req);
    const game = str(req.query.game, "game", 20);
    if (!(game in RANKED)) throw new HttpError(400, "Invalid game", "bad-input");
    return ok(await T.ensureDaily(chain, game), { headers: NO_STORE });
  },

  "GET profile": async (req) => ok(await S.getProfile(chainFromReq(req), addr(req.query.address)), { headers: { "cache-control": "public, max-age=10" } }),
  "POST profile": async (req) => {
    const chain = chainFromReq(req);
    return ok(await S.updateProfile(requireSession(req, chain.network.chainId).address, req.body as Record<string, unknown>));
  },
  "POST profile/delete": async (req) => {
    const chain = chainFromReq(req);
    return ok(await S.deleteAccount(requireSession(req, chain.network.chainId).address));
  },
  "GET avatars": async () => ok({ avatars: S.AVATAR_LIST }),

  "GET referral": async (req) => ok(await S.myReferral(requireSession(req, chainFromReq(req).network.chainId).address), { headers: NO_STORE }),
  "POST referral/use": async (req) => {
    const chain = chainFromReq(req);
    return ok(await S.useReferral(requireSession(req, chain.network.chainId).address, (req.body as Record<string, unknown>).code));
  },
  "GET friends": async (req) => ok({ friends: await S.listFriends(requireSession(req, chainFromReq(req).network.chainId).address) }, { headers: NO_STORE }),
  "POST friends/add": async (req) => {
    const chain = chainFromReq(req);
    return ok(await S.addFriend(requireSession(req, chain.network.chainId).address, (req.body as Record<string, unknown>).friend));
  },
  "POST block": async (req) => {
    const chain = chainFromReq(req);
    return ok(await S.blockPlayer(requireSession(req, chain.network.chainId).address, (req.body as Record<string, unknown>).address));
  },
  "POST report": async (req) => {
    const chain = chainFromReq(req);
    await (await import("./play")).rateLimit(`report:${req.ip}`, 20, 3600);
    return ok(await S.report(chain, requireSession(req, chain.network.chainId).address, req.body as Record<string, unknown>));
  },
  "GET notifications": async (req) => {
    const chain = chainFromReq(req);
    return ok({ items: await S.notifications(chain, requireSession(req, chain.network.chainId).address) }, { headers: NO_STORE });
  },
  "POST notifications/read": async (req) => {
    const chain = chainFromReq(req);
    return ok(await S.markRead(chain, requireSession(req, chain.network.chainId).address));
  },

  "GET rewards": async (req) => {
    const chain = chainFromReq(req);
    return ok({ rewards: await R.myRewards(chain, requireSession(req, chain.network.chainId).address) }, { headers: NO_STORE });
  },
  "POST rewards/claimed": async (req) => {
    const chain = chainFromReq(req);
    return ok(await R.recordClaim(chain, requireSession(req, chain.network.chainId).address, req.body as Record<string, unknown>));
  },
  "GET transparency": async (req) => ok(await R.transparency(chainFromReq(req)), { headers: { "cache-control": "public, max-age=15" } }),
  "GET social": async () => ok({ links: await getSocial() }, { headers: { "cache-control": "public, max-age=60" } }),

  // owner control center: every route re-checks the owner session for THIS chain on the server
  "GET admin/overview": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    return ok(await A.overview(chain), { headers: NO_STORE });
  },
  "GET admin/suspicious": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    return ok({ rows: await A.suspicious(chain) }, { headers: NO_STORE });
  },
  "GET admin/audit": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    return ok({ rows: await q("SELECT id::text, actor, action, detail, created_at FROM admin_audit WHERE chain_id=$1 ORDER BY id DESC LIMIT 100", [chain.network.chainId]) }, { headers: NO_STORE });
  },
  "GET admin/players": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    const s = (req.query.search ?? "").replace(/[%_]/g, "").slice(0, 30);
    const rows = await q("SELECT p.address, p.username, p.country, p.created_at, (SELECT count(*) FROM matches m WHERE m.chain_id=$1 AND m.address=p.address) AS matches FROM profiles p WHERE p.deleted_at IS NULL AND ($2 = '' OR p.username ILIKE $3 OR p.address LIKE $3) ORDER BY p.created_at DESC LIMIT 50", [chain.network.chainId, s, `%${s}%`]);
    return ok({ rows }, { headers: NO_STORE });
  },
  "POST admin/flag": async (req) => {
    const chain = chainFromReq(req);
    const s = requireAdmin(req, chain);
    const b = req.body as Record<string, unknown>;
    if (b.key !== "maintenance" && b.key !== "halted") throw new HttpError(400, "Unknown flag", "bad-input");
    if (typeof b.value !== "boolean") throw new HttpError(400, "value must be boolean", "bad-input");
    await A.setFlag(chain, s.address, b.key, b.value);
    // an offchain halt is not an onchain pause: the response says so explicitly
    return ok({ ok: true, scope: "offchain", onchainPause: "not-sent" });
  },
  "POST admin/disqualify": async (req) => {
    const chain = chainFromReq(req);
    await A.disqualify(chain, requireAdmin(req, chain).address, req.body as Record<string, unknown>, false);
    return ok({ ok: true });
  },
  "POST admin/reinstate": async (req) => {
    const chain = chainFromReq(req);
    await A.disqualify(chain, requireAdmin(req, chain).address, req.body as Record<string, unknown>, true);
    return ok({ ok: true });
  },
  "POST admin/tournaments": async (req) => {
    const chain = chainFromReq(req);
    const s = requireAdmin(req, chain);
    const r = await T.createTournament(chain, s.address, req.body as Record<string, unknown>);
    await A.audit(chain, s.address, "tournament.create", { id: r.id });
    return ok(r);
  },
  "POST admin/tournaments/finalize": async (req) => {
    const chain = chainFromReq(req);
    const s = requireAdmin(req, chain);
    return ok(await T.finalize(chain, s.address, str((req.body as Record<string, unknown>).tournamentId, "tournamentId", 40)));
  },
  "POST admin/tournaments/cancel": async (req) => {
    const chain = chainFromReq(req);
    const s = requireAdmin(req, chain);
    await T.cancel(chain, s.address, str((req.body as Record<string, unknown>).tournamentId, "tournamentId", 40));
    return ok({ ok: true });
  },
  "POST admin/campaigns": async (req) => {
    const chain = chainFromReq(req);
    return ok(await R.draftCampaign(chain, requireAdmin(req, chain).address, req.body as Record<string, unknown>));
  },
  "POST admin/campaigns/activate": async (req) => {
    const chain = chainFromReq(req);
    return ok(await R.activateCampaign(chain, requireAdmin(req, chain).address, req.body as Record<string, unknown>));
  },
  "POST admin/campaigns/allocate": async (req) => {
    const chain = chainFromReq(req);
    if (await getFlag(chain.network.chainId, "halted")) throw new HttpError(503, "Reward distribution is stopped.", "halted");
    return ok(await R.allocate(chain, requireAdmin(req, chain).address, req.body as Record<string, unknown>));
  },
  "GET admin/pending-signatures": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    return ok({ rows: await R.pendingSignatures(chain, req.query.campaignId) }, { headers: NO_STORE });
  },
  "GET admin/campaigns": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    return ok({ rows: await q("SELECT id, tournament_id, title, budget::text, status, claim_deadline, split, onchain_tx FROM campaigns WHERE chain_id=$1 ORDER BY created_at DESC LIMIT 50", [chain.network.chainId]) }, { headers: NO_STORE });
  },
  "POST admin/allocations/sign": async (req) => {
    const chain = chainFromReq(req);
    if (await getFlag(chain.network.chainId, "halted")) throw new HttpError(503, "Reward distribution is stopped.", "halted");
    return ok(await R.storeSignature(chain, requireAdmin(req, chain).address, req.body as Record<string, unknown>));
  },
  "POST admin/social": async (req) => {
    const chain = chainFromReq(req);
    await A.setSocial(requireAdmin(req, chain).address, chain, req.body as Record<string, unknown>);
    return ok({ ok: true });
  },
  "GET admin/reports": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    return ok({ rows: await q("SELECT id::text, reporter, target, reason, status, created_at FROM reports WHERE chain_id=$1 ORDER BY id DESC LIMIT 100", [chain.network.chainId]) }, { headers: NO_STORE });
  },
  "POST admin/reports/resolve": async (req) => {
    const chain = chainFromReq(req);
    const s = requireAdmin(req, chain);
    const b = req.body as Record<string, unknown>;
    const status = ["reviewed", "dismissed", "actioned"].includes(String(b.status)) ? String(b.status) : null;
    if (!status) throw new HttpError(400, "Invalid status", "bad-input");
    await q("UPDATE reports SET status=$3 WHERE chain_id=$1 AND id=$2", [chain.network.chainId, str(b.id, "id", 20), status]);
    await A.audit(chain, s.address, "report.resolve", { id: b.id, status });
    return ok({ ok: true });
  },
  "GET admin/revenue": async (req) => {
    const chain = chainFromReq(req);
    requireAdmin(req, chain);
    const rep = await A.revenueReport(chain);
    if (req.query.format === "csv") return { status: 200, body: A.toCsv(rep.rows), headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": "attachment; filename=revenue.csv", ...NO_STORE } };
    return ok(rep, { headers: NO_STORE });
  },
  "POST admin/revenue": async (req) => {
    const chain = chainFromReq(req);
    await A.addRevenue(chain, requireAdmin(req, chain).address, req.body as Record<string, unknown>);
    return ok({ ok: true });
  },
};

export async function handle(req: ApiReq): Promise<ApiRes> {
  try {
    const key = `${req.method} ${req.path.replace(/^\/+|\/+$/g, "")}`;
    const route = routes[key];
    if (!route) {
      if (Object.keys(routes).some((k) => k.endsWith(` ${req.path}`))) throw new HttpError(405, "Method not allowed.", "method");
      throw new HttpError(404, "Not found.", "not-found");
    }
    assertCsrf(req);
    if (key !== "GET status" && key !== "GET social" && key !== "GET avatars" && !dbConfigured()) throw new HttpError(503, "The database is not connected on this deployment yet.", "db-not-configured");
    const res = await route(req);
    return { ...res, headers: { "x-content-type-options": "nosniff", ...(res.headers ?? {}) } };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: e.message, code: e.code } };
    const code = (e as { code?: string }).code;
    // never leak SQL or stack traces
    console.error("api error", (e as Error).message);
    if (code === "ECONNREFUSED" || code === "ENOTFOUND") return { status: 503, body: { error: "The database could not be reached.", code: "db-unreachable" } };
    return { status: 500, body: { error: "Something went wrong on the server.", code: "server" } };
  }
}
