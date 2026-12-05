import { randomBytes } from "node:crypto";
import { recoverTypedDataAddress, type Hash } from "viem";
import type { ServerChain } from "./config";
import { q, tx } from "./db";
import { HttpError, str } from "./http";
import { readCampaign, vaultEvents, vaultSnapshot } from "./chain";

export const CLAIM_TYPES = {
  Claim: [
    { name: "campaignId", type: "bytes32" },
    { name: "recipient", type: "address" },
    { name: "amount", type: "uint128" },
    { name: "nonce", type: "uint256" },
    { name: "expiry", type: "uint64" },
  ],
} as const;

export function claimDomain(chain: ServerChain) {
  if (!chain.vault) throw new HttpError(503, "No vault is deployed on this network.", "no-contract");
  return { name: "GullyArcRewardVault", version: "1", chainId: chain.network.chainId, verifyingContract: chain.vault } as const;
}

export function claimMessage(a: { campaignId: string; address: string; amount: bigint | string; nonce: bigint | string; expiry: bigint | string }) {
  return { campaignId: a.campaignId as `0x${string}`, recipient: a.address as `0x${string}`, amount: BigInt(a.amount), nonce: BigInt(a.nonce), expiry: BigInt(a.expiry) };
}

const hex32 = (v: unknown, name: string) => {
  if (typeof v !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(v)) throw new HttpError(400, `Invalid ${name}`, "bad-input");
  return v.toLowerCase();
};

/** Draft campaign for a finalized tournament. The owner then creates it onchain from the owner wallet. */
export async function draftCampaign(chain: ServerChain, actor: string, b: Record<string, unknown>): Promise<{ campaignId: string; budget: string; split: string[] }> {
  const tid = str(b.tournamentId, "tournamentId", 40);
  const title = str(b.title, "title", 80);
  const split = (Array.isArray(b.split) ? b.split : []).map((x) => {
    const n = typeof x === "string" && /^\d+$/.test(x) ? BigInt(x) : typeof x === "number" && Number.isInteger(x) ? BigInt(x) : -1n;
    if (n <= 0n) throw new HttpError(400, "split entries must be positive integers in 6-decimal USDC units", "bad-input");
    return n;
  });
  if (split.length < 1 || split.length > 10) throw new HttpError(400, "split must list 1 to 10 prizes", "bad-input");
  const budget = split.reduce((a, c) => a + c, 0n);
  const deadline = new Date(str(b.claimDeadline, "claimDeadline", 40));
  if (Number.isNaN(deadline.getTime()) || deadline.getTime() < Date.now() + 3600_000) throw new HttpError(400, "claimDeadline must be at least an hour away (UTC)", "bad-input");
  const t = (await q<{ status: string }>("SELECT status FROM tournaments WHERE chain_id=$1 AND id=$2", [chain.network.chainId, tid]))[0];
  if (!t) throw new HttpError(404, "Tournament not found on this network.", "not-found");
  const id = `0x${randomBytes(32).toString("hex")}`;
  await q(
    "INSERT INTO campaigns (chain_id, id, tournament_id, title, budget, claim_deadline, split) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)",
    [chain.network.chainId, id, tid, title, budget.toString(), deadline, JSON.stringify(split.map(String))],
  );
  await q("INSERT INTO admin_audit (chain_id, actor, action, detail) VALUES ($1,$2,'campaign.draft',$3::jsonb)", [chain.network.chainId, actor, JSON.stringify({ campaignId: id, budget: budget.toString() })]);
  return { campaignId: id, budget: budget.toString(), split: split.map(String) };
}

/** Marks a campaign active ONLY after the vault itself confirms it exists, is Active and has the stored budget. */
export async function activateCampaign(chain: ServerChain, actor: string, b: Record<string, unknown>): Promise<{ status: "active" }> {
  const id = hex32(b.campaignId, "campaignId");
  const txHash = hex32(b.txHash, "txHash") as Hash;
  const c = (await q<{ budget: string; status: string }>("SELECT budget::text, status FROM campaigns WHERE chain_id=$1 AND id=$2", [chain.network.chainId, id]))[0];
  if (!c) throw new HttpError(404, "Campaign not found on this network.", "not-found");
  const events = await vaultEvents(chain, txHash);
  const created = events.find((e) => e.name === "CampaignCreated" && String(e.args.campaignId).toLowerCase() === id);
  if (!created) throw new HttpError(409, "That transaction did not create this campaign on the vault.", "mismatch");
  const onchain = await readCampaign(chain, id as `0x${string}`);
  if (onchain.status !== 1 || onchain.budget !== BigInt(c.budget)) throw new HttpError(409, "The onchain campaign does not match the saved budget or is not active.", "mismatch");
  await q("UPDATE campaigns SET status='active', onchain_tx=$3 WHERE chain_id=$1 AND id=$2", [chain.network.chainId, id, txHash]);
  await q("INSERT INTO admin_audit (chain_id, actor, action, detail) VALUES ($1,$2,'campaign.activate',$3::jsonb)", [chain.network.chainId, actor, JSON.stringify({ campaignId: id, txHash })]);
  return { status: "active" };
}

/** Creates one pending allocation per winner from the finalized, stored tournament results. Idempotent. */
export async function allocate(chain: ServerChain, actor: string, b: Record<string, unknown>): Promise<{ allocations: number }> {
  const id = hex32(b.campaignId, "campaignId");
  return tx(async (c) => {
    const camp = (await c.query<{ tournament_id: string | null; status: string; split: string[]; claim_deadline: Date }>("SELECT tournament_id, status, split, claim_deadline FROM campaigns WHERE chain_id=$1 AND id=$2 FOR UPDATE", [chain.network.chainId, id])).rows[0];
    if (!camp) throw new HttpError(404, "Campaign not found on this network.", "not-found");
    if (camp.status !== "active") throw new HttpError(409, "The campaign is not active onchain yet, so nothing can become claimable.", "not-active");
    const t = (await c.query<{ status: string }>("SELECT status FROM tournaments WHERE chain_id=$1 AND id=$2", [chain.network.chainId, camp.tournament_id])).rows[0];
    if (t?.status !== "finalized") throw new HttpError(409, "Finalize the tournament first.", "not-final");
    const winners = (await c.query<{ rank: number; address: string }>("SELECT rank, address FROM tournament_results WHERE chain_id=$1 AND tournament_id=$2 AND rank <= $3 ORDER BY rank", [chain.network.chainId, camp.tournament_id, camp.split.length])).rows;
    const expiry = Math.floor(camp.claim_deadline.getTime() / 1000);
    let n = 0;
    for (const w of winners) {
      const r = await c.query(
        `INSERT INTO allocations (chain_id, campaign_id, address, rank, amount, nonce, expiry) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT DO NOTHING`,
        [chain.network.chainId, id, w.address, w.rank, camp.split[w.rank - 1], w.rank, expiry],
      );
      n += r.rowCount ?? 0;
    }
    await c.query("INSERT INTO admin_audit (chain_id, actor, action, detail) VALUES ($1,$2,'campaign.allocate',$3::jsonb)", [chain.network.chainId, actor, JSON.stringify({ campaignId: id, created: n })]);
    return { allocations: n };
  });
}

export async function pendingSignatures(chain: ServerChain, campaignId?: string) {
  const rows = await q<{ campaign_id: string; address: string; rank: number; amount: string; nonce: string; expiry: string }>(
    `SELECT campaign_id, address, rank, amount::text, nonce::text, expiry::text FROM allocations
     WHERE chain_id=$1 AND status='pending-signature' ${campaignId ? "AND campaign_id=$2" : ""} ORDER BY campaign_id, rank`,
    campaignId ? [chain.network.chainId, campaignId] : [chain.network.chainId],
  );
  return rows.map((r) => ({ ...r, typedData: { domain: claimDomain(chain), types: CLAIM_TYPES, primaryType: "Claim", message: { campaignId: r.campaign_id, recipient: r.address, amount: r.amount, nonce: r.nonce, expiry: r.expiry } } }));
}

/** Accepts a signature produced by the reward signer WALLET. The server never holds that private key. */
export async function storeSignature(chain: ServerChain, actor: string, b: Record<string, unknown>): Promise<{ status: "claimable" }> {
  const id = hex32(b.campaignId, "campaignId");
  const address = String(b.address ?? "").toLowerCase();
  const signature = str(b.signature, "signature", 200) as `0x${string}`;
  const a = (await q<{ amount: string; nonce: string; expiry: string; status: string }>("SELECT amount::text, nonce::text, expiry::text, status FROM allocations WHERE chain_id=$1 AND campaign_id=$2 AND address=$3", [chain.network.chainId, id, address]))[0];
  if (!a) throw new HttpError(404, "Allocation not found.", "not-found");
  if (a.status !== "pending-signature") throw new HttpError(409, "This allocation is not waiting for a signature.", "bad-state");
  let signer: string;
  try {
    signer = await recoverTypedDataAddress({ domain: claimDomain(chain), types: CLAIM_TYPES, primaryType: "Claim", message: claimMessage({ campaignId: id, address, amount: a.amount, nonce: a.nonce, expiry: a.expiry }), signature });
  } catch {
    throw new HttpError(400, "Malformed signature.", "bad-signature");
  }
  if (signer.toLowerCase() !== chain.rewardSigner.toLowerCase()) throw new HttpError(403, "That signature was not made by the configured reward signer.", "wrong-signer");
  const camp = (await q<{ status: string }>("SELECT status FROM campaigns WHERE chain_id=$1 AND id=$2", [chain.network.chainId, id]))[0];
  if (camp?.status !== "active") throw new HttpError(409, "Campaign is not active.", "not-active");
  await q("UPDATE allocations SET signature=$4, status='claimable' WHERE chain_id=$1 AND campaign_id=$2 AND address=$3", [chain.network.chainId, id, address, signature]);
  await q("INSERT INTO admin_audit (chain_id, actor, action, detail) VALUES ($1,$2,'allocation.sign',$3::jsonb)", [chain.network.chainId, actor, JSON.stringify({ campaignId: id, address })]);
  await q("INSERT INTO notifications (chain_id, address, kind, body) VALUES ($1,$2,'reward',$3)", [chain.network.chainId, address, "A Testnet USDC reward is ready to claim in the Rewards tab."]);
  return { status: "claimable" };
}

export async function myRewards(chain: ServerChain, address: string) {
  const rows = await q<{ campaign_id: string; title: string; rank: number; amount: string; nonce: string; expiry: string; signature: string | null; status: string; claim_tx: string | null; claim_deadline: Date }>(
    `SELECT a.campaign_id, c.title, a.rank, a.amount::text, a.nonce::text, a.expiry::text, a.signature, a.status, a.claim_tx, c.claim_deadline
     FROM allocations a JOIN campaigns c ON c.chain_id = a.chain_id AND c.id = a.campaign_id
     WHERE a.chain_id=$1 AND a.address=$2 ORDER BY c.created_at DESC`,
    [chain.network.chainId, address],
  );
  return rows.map((r) => ({
    campaignId: r.campaign_id, title: r.title, rank: r.rank, amount: r.amount, nonce: r.nonce, expiry: r.expiry, status: r.status,
    claimTx: r.claim_tx, claimDeadline: r.claim_deadline.toISOString(),
    // the signature is only revealed to its recipient and only while claimable
    signature: r.status === "claimable" ? r.signature : null,
  }));
}

/** Records a claim only after the vault's own Claimed event proves it for THIS recipient. */
export async function recordClaim(chain: ServerChain, address: string, b: Record<string, unknown>): Promise<{ status: "claimed" }> {
  const id = hex32(b.campaignId, "campaignId");
  const txHash = hex32(b.txHash, "txHash") as Hash;
  const a = (await q<{ amount: string; nonce: string; status: string }>("SELECT amount::text, nonce::text, status FROM allocations WHERE chain_id=$1 AND campaign_id=$2 AND address=$3", [chain.network.chainId, id, address]))[0];
  if (!a) throw new HttpError(404, "No reward for this account in that campaign.", "not-found");
  if (a.status === "claimed") return { status: "claimed" };
  const events = await vaultEvents(chain, txHash);
  const ev = events.find((e) => e.name === "Claimed" && String(e.args.campaignId).toLowerCase() === id && String(e.args.recipient).toLowerCase() === address);
  if (!ev || BigInt(String(ev.args.amount)) !== BigInt(a.amount) || BigInt(String(ev.args.nonce)) !== BigInt(a.nonce)) throw new HttpError(409, "That transaction is not a matching claim by this account.", "mismatch");
  await q("UPDATE allocations SET status='claimed', claim_tx=$4, claimed_at=now() WHERE chain_id=$1 AND campaign_id=$2 AND address=$3", [chain.network.chainId, id, address, txHash]);
  await q("INSERT INTO achievements (chain_id, address, badge) VALUES ($1,$2,'reward-claimed') ON CONFLICT DO NOTHING", [chain.network.chainId, address]);
  return { status: "claimed" };
}

export async function transparency(chain: ServerChain) {
  let vault: Awaited<ReturnType<typeof vaultSnapshot>> = null;
  let vaultError: string | undefined;
  try {
    vault = await vaultSnapshot(chain);
  } catch {
    vaultError = "Could not read the vault right now.";
  }
  const campaigns = await q<{ id: string; title: string; budget: string; status: string; claim_deadline: Date; claimed: string; allocated: string; claimable: string }>(
    `SELECT c.id, c.title, c.budget::text, c.status, c.claim_deadline,
            COALESCE((SELECT sum(amount) FROM allocations a WHERE a.chain_id=c.chain_id AND a.campaign_id=c.id AND a.status='claimed'),0)::text AS claimed,
            COALESCE((SELECT sum(amount) FROM allocations a WHERE a.chain_id=c.chain_id AND a.campaign_id=c.id),0)::text AS allocated,
            COALESCE((SELECT sum(amount) FROM allocations a WHERE a.chain_id=c.chain_id AND a.campaign_id=c.id AND a.status='claimable'),0)::text AS claimable
     FROM campaigns c WHERE c.chain_id=$1 ORDER BY c.created_at DESC LIMIT 20`,
    [chain.network.chainId],
  );
  return {
    chainId: chain.network.chainId,
    contracts: { vault: chain.vault ?? null, registry: chain.registry ?? null },
    roles: { owner: chain.owner, rewardSigner: chain.rewardSigner },
    vault: vault ? { usdcBalance: vault.usdcBalance.toString(), totalReserved: vault.totalReserved.toString(), available: vault.available.toString(), paused: vault.paused, treasury: vault.treasury } : null,
    vaultError,
    campaigns: campaigns.map((c) => ({ ...c, claim_deadline: c.claim_deadline.toISOString() })),
  };
}
