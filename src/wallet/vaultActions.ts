import { createWalletClient, custom, type Hash } from "viem";
import type { NetworkConfig } from "@/config/types";
import { getManifest } from "@/config/contracts";
import { getPublicClient, toViemChain } from "@/chain/clients";
import { readWalletChainId, type Eip1193Provider } from "./eip1193";
import { ChainGuardError } from "./usdc";
import { saveAppTx, txKey, type TxRecord } from "@/history/history";
import erc20Min from "@/contracts/abi/erc20-min.json";

/** Re-checks chain and account right before ANY write, exactly like USDC transfers. */
async function guard(n: NetworkConfig, provider: Eip1193Provider, account: `0x${string}`): Promise<void> {
  const chain = await readWalletChainId(provider);
  if (chain !== n.chainId) throw new ChainGuardError(`Wallet is on chain ${chain}; this action is for ${n.name} (${n.chainId}).`);
  const accts = (await provider.request({ method: "eth_accounts" })) as string[];
  if (accts[0]?.toLowerCase() !== account.toLowerCase()) throw new ChainGuardError("The connected wallet account changed. Reconnect and try again.");
}

async function write(n: NetworkConfig, provider: Eip1193Provider, account: `0x${string}`, address: `0x${string}`, abi: readonly unknown[], functionName: string, args: unknown[], kind: TxRecord["kind"]): Promise<{ hash: Hash; track: Promise<TxRecord> }> {
  await guard(n, provider, account);
  const pub = getPublicClient(n);
  const wallet = createWalletClient({ account, chain: toViemChain(n), transport: custom(provider) });
  // simulate first: a revert is shown to the user before they are asked to sign anything
  await pub.simulateContract({ address, abi: abi as never, functionName, args, account } as never);
  const gasPrice = await pub.getGasPrice();
  const maxFeePerGas = (gasPrice * 12n) / 10n > 20_000_000_000n ? (gasPrice * 12n) / 10n : 20_000_000_000n;
  const hash = await wallet.writeContract({ address, abi: abi as never, functionName, args, maxFeePerGas, maxPriorityFeePerGas: 0n } as never);
  const base: TxRecord = { key: txKey(n.chainId, account, hash), chainId: n.chainId, account, hash, direction: "out", counterparty: address, amount: 0n, timestamp: Date.now(), status: "pending", kind, source: "app" };
  saveAppTx(base);
  const track = pub.waitForTransactionReceipt({ hash, timeout: 120_000 }).then((r) => {
    const done: TxRecord = { ...base, status: r.status === "success" ? "confirmed" : "failed", blockNumber: Number(r.blockNumber) };
    saveAppTx(done);
    return done;
  });
  return { hash, track };
}

export interface ClaimArgs {
  campaignId: `0x${string}`;
  amount: bigint;
  nonce: bigint;
  expiry: bigint;
  signature: `0x${string}`;
}

/** Player claim: msg.sender is always the recipient, so the connected wallet must be the rewarded account. */
export function claimReward(n: NetworkConfig, provider: Eip1193Provider, account: `0x${string}`, a: ClaimArgs) {
  const m = getManifest(n);
  if (!m) throw new ChainGuardError(`No reward vault is deployed on ${n.name}.`);
  return write(n, provider, account, m.vault.address, m.vault.abi, "claim", [a.campaignId, a.amount, a.nonce, a.expiry, a.signature], "reward-claim");
}

export function vaultWrite(n: NetworkConfig, provider: Eip1193Provider, account: `0x${string}`, functionName: "fund" | "createCampaign" | "closeCampaign" | "withdrawUnreserved" | "pause" | "unpause" | "setFunder", args: unknown[]) {
  const m = getManifest(n);
  if (!m) throw new ChainGuardError(`No reward vault is deployed on ${n.name}.`);
  return write(n, provider, account, m.vault.address, m.vault.abi, functionName, args, "contract-call");
}

export function approveVault(n: NetworkConfig, provider: Eip1193Provider, account: `0x${string}`, amount: bigint) {
  const m = getManifest(n);
  if (!m) throw new ChainGuardError(`No reward vault is deployed on ${n.name}.`);
  return write(n, provider, account, n.usdc.address, erc20Min, "approve", [m.vault.address, amount], "contract-call");
}

export function registryWrite(n: NetworkConfig, provider: Eip1193Provider, account: `0x${string}`, functionName: "registerGame" | "publishRules" | "createTournament" | "commitResults" | "cancelTournament" | "pause" | "unpause", args: unknown[]) {
  const m = getManifest(n);
  if (!m) throw new ChainGuardError(`No registry is deployed on ${n.name}.`);
  return write(n, provider, account, m.registry.address, m.registry.abi, functionName, args, "contract-call");
}

/** EIP-712 typed-data signature from the CONNECTED wallet (the reward signer wallet). No key ever touches the server. */
export async function signClaimTypedData(n: NetworkConfig, provider: Eip1193Provider, account: `0x${string}`, typedData: { domain: unknown; types: unknown; primaryType: string; message: unknown }): Promise<`0x${string}`> {
  await guard(n, provider, account);
  const payload = JSON.stringify({ ...typedData, types: { EIP712Domain: [{ name: "name", type: "string" }, { name: "version", type: "string" }, { name: "chainId", type: "uint256" }, { name: "verifyingContract", type: "address" }], ...(typedData.types as object) } });
  return (await provider.request({ method: "eth_signTypedData_v4", params: [account, payload] })) as `0x${string}`;
}
