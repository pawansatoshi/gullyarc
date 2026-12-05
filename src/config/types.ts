/**
 * Versioned network adapter contract. Every network-dependent module takes a
 * NetworkConfig (never a bare chain id string) so chain context is explicit.
 */
export type NetworkKey = "testnet" | "mainnet";

export type ReadinessState = "live" | "gated" | "unavailable";

export interface Readiness {
  state: ReadinessState;
  /** Specific, user-facing reason when not live. */
  reason?: string;
}

export interface FeatureFlags {
  publicReads: Readiness;
  walletConnect: Readiness;
  usdcTransfer: Readiness;
  faucet: Readiness;
  contracts: Readiness;
  rankedPlay: Readiness;
  tournaments: Readiness;
  rewards: Readiness;
  checkout: Readiness;
}

export interface RpcCandidate {
  id: string;
  label: string;
  url: string;
  /** "official" is Circle's primary endpoint; "provider" is a documented third-party node provider. */
  kind: "official" | "provider";
}

export interface NetworkConfig {
  adapterVersion: 1;
  key: NetworkKey;
  chainId: number;
  chainIdHex: `0x${string}`;
  name: string;
  /** Short label shown in the header selector. */
  label: string;
  valueLabel: string;
  isRealValue: boolean;
  nativeCurrency: { name: string; symbol: string; decimals: 18 };
  usdc: { address: `0x${string}`; decimals: 6; symbol: "USDC" };
  rpc: RpcCandidate[];
  explorer: string;
  faucetUrl?: string;
  flags: FeatureFlags;
  verification: {
    verifiedAt: string;
    sources: string[];
    notes: string;
  };
}
