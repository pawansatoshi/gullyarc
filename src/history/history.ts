import type { NetworkConfig } from "@/config/types";

/**
 * Transaction history, keyed strictly by chainId + account + tx hash (+ log index).
 * Two sources, merged and labeled:
 *  - "app": transactions this app submitted, kept in localStorage per chain+account.
 *  - "explorer": USDC transfers reported by the chain explorer API (coverage: USDC ERC-20 transfers only).
 */
export type TxStatus = "pending" | "confirmed" | "failed";
export type TxDirection = "in" | "out" | "self";

export interface TxRecord {
  key: string; // `${chainId}:${account}:${hash}:${logIndex ?? "x"}`
  chainId: number;
  account: string;
  hash: string;
  logIndex?: number;
  direction: TxDirection;
  counterparty: string;
  /** USDC base units (6 decimals) */
  amount: bigint;
  timestamp?: number; // ms epoch
  blockNumber?: number;
  status: TxStatus;
  kind: "usdc-transfer" | "reward-claim" | "contract-call";
  source: "app" | "explorer";
}

export function txKey(chainId: number, account: string, hash: string, logIndex?: number): string {
  return `${chainId}:${account.toLowerCase()}:${hash.toLowerCase()}:${logIndex ?? "x"}`;
}

interface StoredTx extends Omit<TxRecord, "amount"> {
  amount: string;
}

const storageKey = (chainId: number, account: string) => `gullyarc:tx:${chainId}:${account.toLowerCase()}`;

export function loadAppTxs(chainId: number, account: string): TxRecord[] {
  try {
    const raw = localStorage.getItem(storageKey(chainId, account));
    if (!raw) return [];
    return (JSON.parse(raw) as StoredTx[])
      .filter((t) => t.chainId === chainId && t.account.toLowerCase() === account.toLowerCase())
      .map((t) => ({ ...t, amount: BigInt(t.amount) }));
  } catch {
    return [];
  }
}

export function saveAppTx(tx: TxRecord): void {
  const list = loadAppTxs(tx.chainId, tx.account).filter((t) => t.key !== tx.key);
  list.unshift(tx);
  const stored: StoredTx[] = list.slice(0, 200).map((t) => ({ ...t, amount: t.amount.toString() }));
  try {
    localStorage.setItem(storageKey(tx.chainId, tx.account), JSON.stringify(stored));
  } catch {
    /* quota */
  }
}

export interface ExplorerPage {
  records: TxRecord[];
  nextPage?: Record<string, string | number>;
}

interface BsItem {
  block_number: number;
  from: { hash: string };
  to: { hash: string };
  log_index: number;
  timestamp: string;
  total: { value: string };
  transaction_hash: string;
  token: { address_hash: string };
}

/** Fetch one page of USDC transfers for the account on this chain only. */
export async function fetchExplorerPage(
  n: NetworkConfig,
  account: string,
  page?: Record<string, string | number>,
  signal?: AbortSignal,
): Promise<ExplorerPage> {
  const params = new URLSearchParams({ type: "ERC-20", token: n.usdc.address });
  if (page) for (const [k, v] of Object.entries(page)) params.set(k, String(v));
  const res = await fetch(`${n.explorer}/api/v2/addresses/${account}/token-transfers?${params}`, { signal });
  if (!res.ok) throw new Error(`Explorer responded ${res.status}`);
  const json = (await res.json()) as { items: BsItem[]; next_page_params: Record<string, string | number> | null };
  const me = account.toLowerCase();
  const records: TxRecord[] = json.items
    .filter((i) => i.token.address_hash.toLowerCase() === n.usdc.address.toLowerCase())
    .map((i) => {
      const from = i.from.hash.toLowerCase();
      const to = i.to.hash.toLowerCase();
      const direction: TxDirection = from === me && to === me ? "self" : from === me ? "out" : "in";
      return {
        key: txKey(n.chainId, account, i.transaction_hash, i.log_index),
        chainId: n.chainId,
        account,
        hash: i.transaction_hash,
        logIndex: i.log_index,
        direction,
        counterparty: direction === "in" ? i.from.hash : i.to.hash,
        amount: BigInt(i.total.value),
        timestamp: Date.parse(i.timestamp),
        blockNumber: i.block_number,
        status: "confirmed" as const,
        kind: "usdc-transfer" as const,
        source: "explorer" as const,
      };
    });
  return { records, nextPage: json.next_page_params ?? undefined };
}

/**
 * Merge app-recorded and explorer records. Explorer rows win once a hash is indexed,
 * so a transfer is never listed twice (native + ERC-20 views are one transfer).
 */
export function mergeHistory(app: TxRecord[], explorer: TxRecord[]): TxRecord[] {
  const indexed = new Set(explorer.map((e) => e.hash.toLowerCase()));
  const pendingOnly = app.filter((a) => !indexed.has(a.hash.toLowerCase()));
  return [...pendingOnly, ...explorer].sort((a, b) => (b.timestamp ?? Date.now()) - (a.timestamp ?? Date.now()));
}
