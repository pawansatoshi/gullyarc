import type { NetworkConfig } from "./types";
import testnetManifest from "../../deployments/5042002.json";
import vaultAbi from "../contracts/abi/GullyArcRewardVault.json";
import registryAbi from "../contracts/abi/GullyArcRegistry.json";

export interface DeployedContract {
  name: "GullyArcRewardVault" | "GullyArcRegistry";
  address: `0x${string}`;
  abi: typeof vaultAbi | typeof registryAbi;
  deployTx: string;
  block: number;
}

export interface Manifest {
  chainId: number;
  roles: { owner: `0x${string}`; treasury: `0x${string}`; rewardSigner: `0x${string}`; resultsSigner: `0x${string}` };
  vault: DeployedContract;
  registry: DeployedContract;
}

/**
 * Deployment manifests are keyed by chain id. A chain without a manifest has NO contracts:
 * there is no cross-chain fallback and no placeholder address.
 */
const MANIFESTS: Record<number, Manifest> = {
  5042002: {
    chainId: 5042002,
    roles: testnetManifest.roles as Manifest["roles"],
    vault: { name: "GullyArcRewardVault", address: testnetManifest.contracts.GullyArcRewardVault.address as `0x${string}`, abi: vaultAbi, deployTx: testnetManifest.contracts.GullyArcRewardVault.deployTx, block: testnetManifest.contracts.GullyArcRewardVault.block },
    registry: { name: "GullyArcRegistry", address: testnetManifest.contracts.GullyArcRegistry.address as `0x${string}`, abi: registryAbi, deployTx: testnetManifest.contracts.GullyArcRegistry.deployTx, block: testnetManifest.contracts.GullyArcRegistry.block },
  },
};

export function getManifest(network: NetworkConfig | undefined): Manifest | undefined {
  if (!network) return undefined;
  const m = MANIFESTS[network.chainId];
  return m && m.chainId === network.chainId ? m : undefined;
}
