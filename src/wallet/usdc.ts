import { createWalletClient, custom, encodeFunctionData, parseAbi, type Hash } from "viem";
import type { NetworkConfig } from "@/config/types";
import { getPublicClient, toViemChain } from "@/chain/clients";
import { txKey, saveAppTx, type TxRecord } from "@/history/history";
import { readWalletChainId, type Eip1193Provider } from "./eip1193";

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 value) returns (bool)",
]);

/** Arc's mempool enforces a 20 gwei maxFeePerGas floor. */
const MIN_FEE_PER_GAS = 20_000_000_000n;

/** The single USDC balance (ERC-20 view, 6 decimals). Native and ERC-20 are one pool: never add them. */
export async function readUsdcBalance(n: NetworkConfig, account: `0x${string}`): Promise<bigint> {
  return getPublicClient(n).readContract({
    address: n.usdc.address,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [account],
  });
}

export interface FeeEstimate {
  gas: bigint;
  maxFeePerGas: bigint;
  /** Worst-case fee in native 18-decimal units (this is the gas view of the same USDC). */
  feeNative: bigint;
}

export async function estimateTransferFee(
  n: NetworkConfig,
  from: `0x${string}`,
  to: `0x${string}`,
  amount: bigint,
): Promise<FeeEstimate> {
  const client = getPublicClient(n);
  const data = encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, amount] });
  const [gas, gasPrice] = await Promise.all([
    client.estimateGas({ account: from, to: n.usdc.address, data }),
    client.getGasPrice(),
  ]);
  const maxFeePerGas = (gasPrice * 12n) / 10n > MIN_FEE_PER_GAS ? (gasPrice * 12n) / 10n : MIN_FEE_PER_GAS;
  return { gas, maxFeePerGas, feeNative: gas * maxFeePerGas };
}

export class ChainGuardError extends Error {}

export interface SendArgs {
  network: NetworkConfig;
  provider: Eip1193Provider;
  from: `0x${string}`;
  to: `0x${string}`;
  amount: bigint;
  fee: FeeEstimate;
}

/**
 * Send USDC. Revalidates the wallet's chain id and account IMMEDIATELY before the write,
 * pins the original chain/account for receipt tracking, and never auto-retries a broadcast.
 */
export async function sendUsdc(a: SendArgs): Promise<{ hash: Hash; track: Promise<TxRecord> }> {
  const { network: n, provider, from, to, amount, fee } = a;
  const actualChain = await readWalletChainId(provider);
  if (actualChain !== n.chainId) {
    throw new ChainGuardError(`Wallet is on chain ${actualChain}; this transfer is for ${n.name} (${n.chainId}).`);
  }
  const accts = (await provider.request({ method: "eth_accounts" })) as string[];
  if (accts[0]?.toLowerCase() !== from.toLowerCase()) {
    throw new ChainGuardError("The connected wallet account changed. Reconnect and review the transfer again.");
  }
  const wallet = createWalletClient({ account: from, chain: toViemChain(n), transport: custom(provider) });
  const hash = await wallet.writeContract({
    address: n.usdc.address,
    abi: erc20Abi,
    functionName: "transfer",
    args: [to, amount],
    gas: fee.gas + fee.gas / 5n,
    maxFeePerGas: fee.maxFeePerGas,
    maxPriorityFeePerGas: 0n,
  });
  const base: TxRecord = {
    key: txKey(n.chainId, from, hash),
    chainId: n.chainId,
    account: from,
    hash,
    direction: "out",
    counterparty: to,
    amount,
    timestamp: Date.now(),
    status: "pending",
    kind: "usdc-transfer",
    source: "app",
  };
  saveAppTx(base);
  // receipt tracking stays bound to the ORIGINAL chain's pool, whatever the UI selects later
  const track = getPublicClient(n)
    .waitForTransactionReceipt({ hash, timeout: 120_000 })
    .then((r) => {
      const done: TxRecord = { ...base, status: r.status === "success" ? "confirmed" : "failed", blockNumber: Number(r.blockNumber) };
      saveAppTx(done);
      return done;
    });
  return { hash, track };
}
