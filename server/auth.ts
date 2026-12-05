import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { verifyMessage } from "viem";
import { ADMIN_SESSION_TTL_SEC, ALLOWED_HOSTS, SESSION_TTL_SEC, getChain, sessionSecret, type ServerChain } from "./config";
import { cookieHeader, HttpError, parseCookies, type ApiReq } from "./http";
import { q } from "./db";

export interface Session {
  address: string;
  chainId: number;
  expires: number;
  admin: boolean;
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (secret: string, payload: string) => createHmac("sha256", secret).update(payload).digest();

export function cookieName(chainId: number): string {
  return `ga_s_${chainId}`;
}

export function mintToken(s: Session): string {
  const secret = sessionSecret();
  if (!secret) throw new HttpError(503, "Session signing is not configured by the owner.", "auth-not-configured");
  const payload = b64(JSON.stringify(s));
  return `${payload}.${b64(sign(secret, payload))}`;
}

export function readToken(token: string | undefined, chainId: number): Session | null {
  const secret = sessionSecret();
  if (!secret || !token) return null;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return null;
  const good = sign(secret, payload);
  const given = Buffer.from(mac, "base64url");
  if (given.length !== good.length || !timingSafeEqual(given, good)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    // chain-specific sessions: a token minted for another chain is never valid here
    if (s.chainId !== chainId || s.expires < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

export function sessionFrom(req: ApiReq, chainId: number): Session | null {
  return readToken(parseCookies(req.headers.cookie)[cookieName(chainId)], chainId);
}

export function requireSession(req: ApiReq, chainId: number): Session {
  const s = sessionFrom(req, chainId);
  if (!s) throw new HttpError(401, "Sign in with your wallet first.", "unauthenticated");
  return s;
}

export function requireAdmin(req: ApiReq, chain: ServerChain): Session {
  const s = requireSession(req, chain.network.chainId);
  if (!s.admin || s.address !== chain.owner.toLowerCase()) throw new HttpError(403, "Owner access required.", "forbidden");
  return s;
}

export function hostOf(req: ApiReq): string {
  const host = (req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].trim().split(":")[0].toLowerCase();
  if (!ALLOWED_HOSTS.includes(host) && !/^gullyarc[a-z0-9-]*\.vercel\.app$/.test(host) && !/^[a-z0-9]+\.preview\.studio\.arc\.io$/.test(host)) throw new HttpError(400, "Unsupported host for sign-in.", "bad-host");
  return host;
}

/** CSRF: SameSite=Strict cookies + a custom header + same-origin Origin check on every state change. */
export function assertCsrf(req: ApiReq): void {
  if (req.method === "GET") return;
  if (req.headers["x-requested-with"] !== "gullyarc") throw new HttpError(403, "Missing request header.", "csrf");
  const origin = req.headers.origin;
  if (origin) {
    let h = "";
    try {
      h = new URL(origin).host;
    } catch {
      throw new HttpError(403, "Bad origin.", "csrf");
    }
    const host = (req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].trim();
    if (h !== host) throw new HttpError(403, "Cross-origin request refused.", "csrf");
  }
}

export function buildSignInMessage(a: { domain: string; address: string; chainId: number; nonce: string; issuedAt: string; expiresAt: string }): string {
  return [
    `${a.domain} wants you to sign in with your Arc account:`,
    a.address,
    "",
    "Sign in to GullyArc. This signature costs no gas and moves no funds.",
    "",
    `URI: https://${a.domain}`,
    "Version: 1",
    `Chain ID: ${a.chainId}`,
    `Nonce: ${a.nonce}`,
    `Issued At: ${a.issuedAt}`,
    `Expiration Time: ${a.expiresAt}`,
  ].join("\n");
}

export async function issueNonce(req: ApiReq, chain: ServerChain, address: string): Promise<{ nonce: string; message: string; expiresAt: string }> {
  const nonce = randomBytes(16).toString("hex");
  const now = new Date();
  const exp = new Date(now.getTime() + 5 * 60_000);
  const message = buildSignInMessage({ domain: hostOf(req), address: toChecksumLike(address), chainId: chain.network.chainId, nonce, issuedAt: now.toISOString(), expiresAt: exp.toISOString() });
  await q("INSERT INTO auth_nonces (chain_id, nonce, address, message, expires_at) VALUES ($1,$2,$3,$4,$5)", [chain.network.chainId, nonce, address, message, exp]);
  return { nonce, message, expiresAt: exp.toISOString() };
}

// The message must show the address exactly as the wallet will sign it; wallets accept any case, so we keep the lowercase form.
const toChecksumLike = (a: string) => a;

export async function verifySignIn(req: ApiReq, chain: ServerChain, address: string, nonce: string, signature: string): Promise<{ session: Session; cookie: string }> {
  const rows = await q<{ message: string; address: string; expires_at: Date; used_at: Date | null }>(
    "UPDATE auth_nonces SET used_at = now() WHERE chain_id = $1 AND nonce = $2 AND used_at IS NULL AND expires_at > now() RETURNING message, address, expires_at, used_at",
    [chain.network.chainId, nonce],
  );
  const row = rows[0];
  if (!row || row.address !== address) throw new HttpError(400, "Sign-in request expired or already used.", "bad-nonce");
  // domain binding: the stored message embeds the host that requested it
  if (!row.message.startsWith(`${hostOf(req)} wants you`)) throw new HttpError(400, "Sign-in was requested for a different site.", "bad-domain");
  let valid = false;
  try {
    valid = await verifyMessage({ address: address as `0x${string}`, message: row.message, signature: signature as `0x${string}` });
  } catch {
    valid = false;
  }
  if (!valid) throw new HttpError(401, "Signature does not match this address.", "bad-signature");
  const isOwner = address === chain.owner.toLowerCase();
  const ttl = isOwner ? ADMIN_SESSION_TTL_SEC : SESSION_TTL_SEC;
  const session: Session = { address, chainId: chain.network.chainId, expires: Date.now() + ttl * 1000, admin: isOwner };
  const secure = hostOf(req) !== "localhost" && hostOf(req) !== "127.0.0.1";
  return { session, cookie: cookieHeader(cookieName(chain.network.chainId), mintToken(session), ttl, secure) };
}

export function clearCookie(chainId: number, secure: boolean): string {
  return cookieHeader(cookieName(chainId), "", 0, secure);
}

export function chainFromReq(req: ApiReq): ServerChain {
  const raw = req.query.chainId ?? (req.body as { chainId?: unknown } | null)?.chainId;
  const n = typeof raw === "string" ? Number(raw) : raw;
  if (typeof n !== "number" || !Number.isInteger(n)) throw new HttpError(400, "chainId is required.", "bad-chain");
  const c = getChain(n);
  if (!c) throw new HttpError(400, `Chain ${n} is not configured on this server.`, "unknown-chain");
  // body and query must agree if both are present: reject cross-chain request smuggling
  const b = (req.body as { chainId?: unknown } | null)?.chainId;
  const qv = req.query.chainId;
  if (b !== undefined && qv !== undefined && Number(b) !== Number(qv)) throw new HttpError(400, "chainId mismatch between query and body.", "chain-mismatch");
  return c;
}
