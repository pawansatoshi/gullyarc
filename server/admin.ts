import type { ServerChain } from "./config";
import { dbConfigured, q } from "./db";
import { HttpError, addr, int, oneOf, str } from "./http";
import { chainClient } from "./chain";

export const SOCIAL_KEYS = ["github", "x", "youtube", "telegram", "discord", "linkedin"] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];
const SOCIAL_HOSTS: Record<SocialKey, RegExp> = {
  github: /^github\.com$/, x: /^(x|twitter)\.com$/, youtube: /^(www\.)?youtube\.com$/, telegram: /^t\.me$/, discord: /^(discord\.gg|discord\.com)$/, linkedin: /^(www\.)?linkedin\.com$/,
};

export interface SocialLink {
  url: string;
  /** "confirmed": named as the owner's in the project instructions. "owner-supplied": listed in the spec, ownership not independently verified. */
  provenance: "confirmed" | "owner-supplied";
}

/** Defaults come from the owner's own specification files. Nothing here is invented. */
export const SOCIAL_DEFAULTS: Partial<Record<SocialKey, SocialLink>> = {
  github: { url: "https://github.com/pawansatoshi", provenance: "confirmed" },
  x: { url: "https://x.com/pawansatoshix", provenance: "confirmed" },
  youtube: { url: "https://youtube.com/@PawanSatoshi", provenance: "owner-supplied" },
  telegram: { url: "https://t.me/pawansatoshiji", provenance: "owner-supplied" },
  linkedin: { url: "https://www.linkedin.com/in/pawan-upadhyay-2a3816349/", provenance: "owner-supplied" },
  discord: { url: "https://discord.gg/hvHNpT4xX", provenance: "owner-supplied" },
};

export function validateSocialUrl(key: SocialKey, url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new HttpError(400, "Not a valid URL.", "bad-input");
  }
  if (u.protocol !== "https:" || !SOCIAL_HOSTS[key].test(u.hostname)) throw new HttpError(400, `That does not look like a ${key} link.`, "bad-input");
  return u.toString();
}

export async function getSocial(): Promise<Record<string, SocialLink>> {
  if (!dbConfigured()) return { ...(SOCIAL_DEFAULTS as Record<string, SocialLink>) };
  const row = (await q<{ value: Record<string, SocialLink> }>("SELECT value FROM site_settings WHERE chain_id=0 AND key='social'"))[0];
  return { ...(SOCIAL_DEFAULTS as Record<string, SocialLink>), ...(row?.value ?? {}) };
}

export async function setSocial(actor: string, chain: ServerChain, b: Record<string, unknown>): Promise<void> {
  const key = oneOf(b.key, "key", SOCIAL_KEYS);
  const url = b.url === "" ? "" : validateSocialUrl(key, str(b.url, "url", 300));
  const current = (await q<{ value: Record<string, SocialLink> }>("SELECT value FROM site_settings WHERE chain_id=0 AND key='social'"))[0]?.value ?? {};
  if (url === "") delete current[key];
  else current[key] = { url, provenance: "owner-supplied" };
  await q("INSERT INTO site_settings (chain_id, key, value) VALUES (0,'social',$1::jsonb) ON CONFLICT (chain_id,key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()", [JSON.stringify(current)]);
  await audit(chain, actor, "social.set", { key, url });
}

export async function audit(chain: ServerChain, actor: string, action: string, detail: Record<string, unknown> = {}): Promise<void> {
  await q("INSERT INTO admin_audit (chain_id, actor, action, detail) VALUES ($1,$2,$3,$4::jsonb)", [chain.network.chainId, actor, action, JSON.stringify(detail)]);
}

export async function setFlag(chain: ServerChain, actor: string, key: "maintenance" | "halted", value: boolean): Promise<void> {
  await q("INSERT INTO site_settings (chain_id, key, value) VALUES ($1,$2,$3::jsonb) ON CONFLICT (chain_id,key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()", [chain.network.chainId, key, JSON.stringify(value)]);
  await audit(chain, actor, `flag.${key}`, { value });
}

export async function overview(chain: ServerChain) {
  const id = chain.network.chainId;
  const one = async (sql: string, p: unknown[] = [id]) => Number((await q<{ n: string }>(sql, p))[0].n);
  const flags = await q<{ key: string; value: unknown }>("SELECT key, value FROM site_settings WHERE chain_id=$1", [id]);
  let rpcBlock: string | null = null;
  try {
    rpcBlock = (await chainClient(chain).getBlockNumber()).toString();
  } catch {
    rpcBlock = null;
  }
  return {
    chainId: id,
    players: await one("SELECT count(DISTINCT address)::text AS n FROM matches WHERE chain_id=$1"),
    verifiedMatches: await one("SELECT count(*)::text AS n FROM matches WHERE chain_id=$1 AND status='verified'"),
    rejectedMatches: await one("SELECT count(*)::text AS n FROM matches WHERE chain_id=$1 AND status='rejected'"),
    tournaments: await one("SELECT count(*)::text AS n FROM tournaments WHERE chain_id=$1"),
    openReports: await one("SELECT count(*)::text AS n FROM reports WHERE chain_id=$1 AND status='open'"),
    pendingSignatures: await one("SELECT count(*)::text AS n FROM allocations WHERE chain_id=$1 AND status='pending-signature'"),
    flags: Object.fromEntries(flags.map((f) => [f.key, f.value])),
    rpcBlock,
  };
}

export async function suspicious(chain: ServerChain) {
  return q<{ address: string; rejected: string; verified: string; fastest_ms: number | null; reasons: string[] }>(
    `SELECT address, count(*) FILTER (WHERE status='rejected')::text AS rejected, count(*) FILTER (WHERE status='verified')::text AS verified,
            min(duration_ms) FILTER (WHERE status='verified') AS fastest_ms, array_remove(array_agg(DISTINCT reject_reason), NULL) AS reasons
     FROM matches WHERE chain_id=$1 AND created_at > now() - interval '7 days'
     GROUP BY address HAVING count(*) FILTER (WHERE status='rejected') >= 2 ORDER BY count(*) FILTER (WHERE status='rejected') DESC LIMIT 50`,
    [chain.network.chainId],
  );
}

export async function disqualify(chain: ServerChain, actor: string, b: Record<string, unknown>, lift: boolean): Promise<void> {
  const a = addr(b.address);
  if (lift) {
    await q("UPDATE disqualifications SET lifted_at=now() WHERE chain_id=$1 AND address=$2 AND lifted_at IS NULL", [chain.network.chainId, a]);
    await audit(chain, actor, "player.reinstate", { address: a });
  } else {
    await q("INSERT INTO disqualifications (chain_id, address, reason, created_by) VALUES ($1,$2,$3,$4)", [chain.network.chainId, a, str(b.reason, "reason", 300), actor]);
    await audit(chain, actor, "player.disqualify", { address: a, reason: b.reason });
  }
}

export async function addRevenue(chain: ServerChain, actor: string, b: Record<string, unknown>): Promise<void> {
  const kind = oneOf(b.kind, "kind", ["product-sale", "sponsorship", "subscription", "ad", "creator-support", "expense", "reward-expense", "refund", "treasury-receipt"] as const);
  const amount = int(b.amount, "amount", -1_000_000_000_000, 1_000_000_000_000);
  if (typeof b.isTest !== "boolean") throw new HttpError(400, "isTest must be stated explicitly (true for Testnet demonstrations).", "bad-input");
  if (chain.network.isRealValue === false && b.isTest === false) throw new HttpError(400, "Testnet records must be marked as test.", "bad-input");
  await q("INSERT INTO revenue_records (chain_id, kind, amount, tx_hash, note, is_test) VALUES ($1,$2,$3,$4,$5,$6)", [chain.network.chainId, kind, amount, b.txHash ? str(b.txHash, "txHash", 80) : null, b.note ? str(b.note, "note", 200) : null, b.isTest]);
  await audit(chain, actor, "revenue.add", { kind, amount });
}

export async function revenueReport(chain: ServerChain) {
  const rows = await q<{ id: string; kind: string; amount: string; tx_hash: string | null; note: string | null; is_test: boolean; created_at: Date }>(
    "SELECT id::text, kind, amount::text, tx_hash, note, is_test, created_at FROM revenue_records WHERE chain_id=$1 ORDER BY created_at DESC LIMIT 1000", [chain.network.chainId]);
  const inKinds = ["product-sale", "sponsorship", "subscription", "ad", "creator-support", "treasury-receipt"];
  const sum = (test: boolean, income: boolean) => rows.filter((r) => r.is_test === test && (inKinds.includes(r.kind) === income)).reduce((s, r) => s + BigInt(r.amount), 0n);
  return {
    // Testnet demonstrations are never counted as income; real income is zero until genuinely recorded.
    actual: { income: sum(false, true).toString(), costs: sum(false, false).toString() },
    testDemonstrations: { income: sum(true, true).toString(), costs: sum(true, false).toString() },
    hypotheticalProjections: null as null,
    rows,
  };
}

export function toCsv(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return "id,kind,amount,tx_hash,note,is_test,created_at\n";
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v instanceof Date ? v.toISOString() : String(v ?? "");
    // neutralise spreadsheet formula injection
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `${cols.join(",")}\n${rows.map((r) => cols.map((c) => esc(r[c])).join(",")).join("\n")}\n`;
}
