import { createPublicClient, custom, defineChain, type PublicClient } from "viem";
import type { NetworkConfig } from "@/config/types";
import { getPool } from "./rpcPool";

/** viem chain definition derived from the verified network config. */
export function toViemChain(n: NetworkConfig) {
  return defineChain({
    id: n.chainId,
    name: n.name,
    nativeCurrency: n.nativeCurrency,
    rpcUrls: { default: { http: n.rpc.map((r) => r.url) } },
    blockExplorers: { default: { name: "Arc Explorer", url: n.explorer } },
  });
}

const clients = new Map<number, PublicClient>();

/**
 * Public client pinned to ONE chain. All reads go through that chain's RpcPool
 * (latency-ranked, health-checked, same-chain failover only).
 */
export function getPublicClient(n: NetworkConfig): PublicClient {
  let c = clients.get(n.chainId);
  if (!c) {
    const pool = getPool(n);
    c = createPublicClient({
      chain: toViemChain(n),
      transport: custom({
        request: ({ method, params }) => pool.request(method, (params as unknown[] | undefined) ?? []) as Promise<never>,
      }),
    }) as PublicClient;
    clients.set(n.chainId, c);
  }
  return c;
}
