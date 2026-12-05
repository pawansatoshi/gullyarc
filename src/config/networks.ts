import type { NetworkConfig, NetworkKey } from "./types";

/**
 * Central typed network registry.
 *
 * Testnet values were verified live on 2026-12-05 (see NETWORKS.md):
 * eth_chainId on every listed RPC returned 0x4cef52, USDC bytecode exists at the
 * predeploy address and decimals() returned 6, explorer API reachable.
 *
 * Mainnet is deliberately NOT registered yet. It is added only after the owner
 * confirms the mainnet disclaimer (see CHECKLIST.md, section 3/36). Until then
 * every mainnet lookup resolves to `undefined` and the UI shows an explicit
 * "unavailable" state. No Testnet value is ever used as a Mainnet fallback.
 */
export const TESTNET: NetworkConfig = {
  adapterVersion: 1,
  key: "testnet",
  chainId: 5042002,
  chainIdHex: "0x4cef52",
  name: "Arc Testnet",
  label: "TESTNET",
  valueLabel: "TEST USDC / NO REAL VALUE",
  isRealValue: false,
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  usdc: { address: "0x3600000000000000000000000000000000000000", decimals: 6, symbol: "USDC" },
  rpc: [
    { id: "circle", label: "Circle (primary)", url: "https://rpc.testnet.arc.io", kind: "official" },
    { id: "quicknode", label: "QuickNode", url: "https://rpc.quicknode.testnet.arc.io", kind: "provider" },
    { id: "drpc", label: "dRPC", url: "https://rpc.drpc.testnet.arc.io", kind: "provider" },
    { id: "blockdaemon", label: "Blockdaemon", url: "https://rpc.blockdaemon.testnet.arc.io", kind: "provider" },
  ],
  explorer: "https://explorer.testnet.arc.io",
  faucetUrl: "https://faucet.circle.com/",
  flags: {
    publicReads: { state: "live" },
    walletConnect: { state: "live" },
    usdcTransfer: { state: "live" },
    faucet: { state: "live" },
    contracts: {
      state: "unavailable",
      reason: "GullyArc contracts are not deployed on Arc Testnet yet (no address recorded in deployments/5042002.json).",
    },
    rankedPlay: {
      state: "unavailable",
      reason: "Ranked play needs the persistent database and server-side result validation, which are not connected yet.",
    },
    tournaments: {
      state: "unavailable",
      reason: "Tournaments need the database and a funded reward vault, neither of which exists yet.",
    },
    rewards: {
      state: "unavailable",
      reason: "No funded reward vault is deployed. Rewards are never shown as claimable until funds exist.",
    },
    checkout: { state: "gated", reason: "Commercial features are off for the non-commercial prototype." },
  },
  verification: {
    verifiedAt: "2026-12-05",
    sources: [
      "https://docs.arc.io/arc/references/rpc-endpoints.md",
      "eth_chainId / eth_blockNumber / eth_getCode / eth_call probes against each RPC",
      "https://explorer.testnet.arc.io/api/v2/stats",
    ],
    notes: "All four RPC endpoints answered chain id 0x4cef52. Native gas is 18-decimal USDC; the ERC-20 view is 6 decimals.",
  },
};

const REGISTRY: Partial<Record<NetworkKey, NetworkConfig>> = {
  testnet: TESTNET,
};

export function getNetwork(key: NetworkKey): NetworkConfig | undefined {
  return REGISTRY[key];
}

export function requireNetwork(key: NetworkKey): NetworkConfig {
  const n = REGISTRY[key];
  if (!n) throw new Error(`Network "${key}" is not configured`);
  return n;
}

export function networkByChainId(chainId: number): NetworkConfig | undefined {
  return Object.values(REGISTRY).find((n) => n?.chainId === chainId);
}

/** Validate a client-supplied chain id against the selected network. Never trust the client. */
export function assertChain(expected: NetworkConfig, claimed: number): void {
  if (expected.chainId !== claimed) {
    throw new Error(`Chain mismatch: expected ${expected.chainId}, got ${claimed}`);
  }
}

export function explorerTx(n: NetworkConfig, hash: string): string {
  return `${n.explorer}/tx/${hash}`;
}
export function explorerAddress(n: NetworkConfig, address: string): string {
  return `${n.explorer}/address/${address}`;
}

export const NETWORK_KEYS: NetworkKey[] = ["testnet", "mainnet"];
