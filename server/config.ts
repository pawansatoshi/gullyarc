import { TESTNET } from "../src/config/networks";
import { getManifest } from "../src/config/contracts";
import type { NetworkConfig } from "../src/config/types";

/**
 * Server-side chain registry. Derived from the SAME verified configuration as the frontend.
 * A chain id that is not in this registry is rejected on every route: there is no default chain
 * and no fallback to Testnet.
 */
export interface ServerChain {
  network: NetworkConfig;
  owner: `0x${string}`;
  rewardSigner: `0x${string}`;
  vault?: `0x${string}`;
  registry?: `0x${string}`;
}

function build(n: NetworkConfig): ServerChain | undefined {
  const m = getManifest(n);
  if (!m) return undefined;
  return { network: n, owner: m.roles.owner, rewardSigner: m.roles.rewardSigner, vault: m.vault.address, registry: m.registry.address };
}

const base = new Map<number, ServerChain>();
const t = build(TESTNET);
if (t) base.set(TESTNET.chainId, t);

/** Test fixtures can add synthetic chains. Never used in production code paths. */
const extra = new Map<number, ServerChain>();
export function registerTestChain(c: ServerChain): void {
  extra.set(c.network.chainId, c);
}
export function clearTestChains(): void {
  extra.clear();
}

export function getChain(chainId: number): ServerChain | undefined {
  return extra.get(chainId) ?? base.get(chainId);
}

export const SESSION_TTL_SEC = 8 * 3600;
export const ADMIN_SESSION_TTL_SEC = 2 * 3600;
export const CHALLENGE_TTL_SEC = 15 * 60;
export const ALLOWED_HOSTS = ["gullyarc.vercel.app", "gullyarc-tkwf.vercel.app", "localhost", "127.0.0.1"];

export function sessionSecret(): string | undefined {
  const s = process.env.SESSION_SECRET;
  return s && s.length >= 32 ? s : undefined;
}
