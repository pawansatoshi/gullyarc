import { createPublicClient, decodeEventLog, fallback, http, type PublicClient, type Hash } from "viem";
import type { ServerChain } from "./config";
import { toViemChain } from "../src/chain/clients";
import vaultAbi from "../src/contracts/abi/GullyArcRewardVault.json";
import erc20 from "../src/contracts/abi/erc20-min.json";
import { HttpError } from "./http";

/** Server-side chain client pinned to ONE chain. Public endpoints are tried in order; a per-chain env override wins. */
export function chainClient(chain: ServerChain): PublicClient {
  const key = chain.network.name.replace(/\s+/g, "_"); // Arc_Testnet
  const override = process.env[`RPC_URL_${key}`];
  const urls = override ? [override, ...chain.network.rpc.map((r) => r.url)] : chain.network.rpc.map((r) => r.url);
  return createPublicClient({
    chain: toViemChain(chain.network),
    transport: fallback(urls.map((u) => http(u, { timeout: 8000, retryCount: 1 }))),
  }) as PublicClient;
}

export interface OnchainCampaign {
  budget: bigint;
  claimed: bigint;
  claimDeadline: bigint;
  status: number;
  metadataHash: `0x${string}`;
}

export async function readCampaign(chain: ServerChain, campaignId: `0x${string}`): Promise<OnchainCampaign> {
  if (!chain.vault) throw new HttpError(503, "No vault is deployed on this network.", "no-contract");
  const r = (await chainClient(chain).readContract({ address: chain.vault, abi: vaultAbi, functionName: "campaignOf", args: [campaignId] })) as OnchainCampaign;
  return r;
}

export async function vaultSnapshot(chain: ServerChain): Promise<{ usdcBalance: bigint; totalReserved: bigint; available: bigint; paused: boolean; owner: string; rewardSigner: string; treasury: string } | null> {
  if (!chain.vault) return null;
  const c = chainClient(chain);
  const [usdcBalance, totalReserved, paused, owner, rewardSigner, treasury] = await Promise.all([
    c.readContract({ address: chain.network.usdc.address, abi: erc20, functionName: "balanceOf", args: [chain.vault] }) as Promise<bigint>,
    c.readContract({ address: chain.vault, abi: vaultAbi, functionName: "totalReserved" }) as Promise<bigint>,
    c.readContract({ address: chain.vault, abi: vaultAbi, functionName: "paused" }) as Promise<boolean>,
    c.readContract({ address: chain.vault, abi: vaultAbi, functionName: "owner" }) as Promise<string>,
    c.readContract({ address: chain.vault, abi: vaultAbi, functionName: "rewardSigner" }) as Promise<string>,
    c.readContract({ address: chain.vault, abi: vaultAbi, functionName: "treasury" }) as Promise<string>,
  ]);
  return { usdcBalance, totalReserved, available: usdcBalance - totalReserved, paused, owner, rewardSigner, treasury };
}

/** Verifies a successful tx on this chain that touched the vault and returns the vault events it emitted. */
export async function vaultEvents(chain: ServerChain, hash: Hash): Promise<Array<{ name: string; args: Record<string, unknown> }>> {
  if (!chain.vault) throw new HttpError(503, "No vault is deployed on this network.", "no-contract");
  let receipt;
  try {
    receipt = await chainClient(chain).getTransactionReceipt({ hash });
  } catch {
    throw new HttpError(404, "Transaction not found on this network yet.", "tx-not-found");
  }
  if (receipt.status !== "success") throw new HttpError(409, "That transaction failed on chain.", "tx-failed");
  const out: Array<{ name: string; args: Record<string, unknown> }> = [];
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== chain.vault.toLowerCase()) continue;
    try {
      const d = decodeEventLog({ abi: vaultAbi, data: log.data, topics: log.topics }) as unknown as { eventName: string; args: Record<string, unknown> };
      out.push({ name: d.eventName, args: d.args });
    } catch {
      /* not a vault event we know */
    }
  }
  return out;
}
