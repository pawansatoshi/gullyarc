import type { NetworkConfig, RpcCandidate } from "@/config/types";

/**
 * Same-chain RPC selection, health, failover.
 * - Never crosses chains: every endpoint must answer the network's chain id.
 * - Read-only methods are retried with jittered backoff and failover.
 * - State-changing methods are refused here: user transactions are signed and
 *   broadcast by the user's wallet, and receipts are reconciled by hash.
 */

export interface ProbeResult {
  id: string;
  label: string;
  ok: boolean;
  latencyMs?: number;
  block?: bigint;
  error?: string;
  checkedAt: number;
}

const READ_ONLY = new Set([
  "eth_chainId", "eth_blockNumber", "eth_getBalance", "eth_call", "eth_estimateGas", "eth_gasPrice",
  "eth_getTransactionReceipt", "eth_getTransactionByHash", "eth_getBlockByNumber", "eth_getCode",
  "eth_getLogs", "eth_feeHistory", "eth_maxPriorityFeePerGas", "eth_getTransactionCount", "net_version",
  "eth_getBlockByHash", "eth_getStorageAt",
]);

const TIMEOUT_MS = 6000;
const MAX_STALE_BLOCKS = 30n;
const BREAKER_THRESHOLD = 3;
const BREAKER_COOLDOWN_MS = 30_000;

interface EndpointState {
  failures: number;
  openUntil: number;
  lastProbe?: ProbeResult;
}

type Fetch = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

class JsonRpcError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

async function rawRpc(url: string, method: string, params: unknown[], f: Fetch, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await f(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { result?: unknown; error?: { code: number; message: string } };
    if (json.error) throw new JsonRpcError(json.error.code, json.error.message);
    return json.result;
  } finally {
    clearTimeout(t);
  }
}

export class RpcPool {
  readonly network: NetworkConfig;
  private state = new Map<string, EndpointState>();
  private inflight = new Map<string, Promise<unknown>>();
  private f: Fetch;

  constructor(network: NetworkConfig, f: Fetch = (...a) => fetch(...a)) {
    this.network = network;
    this.f = f;
    for (const c of network.rpc) this.state.set(c.id, { failures: 0, openUntil: 0 });
  }

  /** Probe one endpoint: chain id must match; reports latency and head block. */
  async probe(c: RpcCandidate): Promise<ProbeResult> {
    const started = performance.now();
    const base = { id: c.id, label: c.label, checkedAt: Date.now() };
    try {
      const idHex = (await rawRpc(c.url, "eth_chainId", [], this.f)) as string;
      if (parseInt(idHex, 16) !== this.network.chainId) {
        return { ...base, ok: false, error: `wrong chain ${parseInt(idHex, 16)}` };
      }
      const blockHex = (await rawRpc(c.url, "eth_blockNumber", [], this.f)) as string;
      return { ...base, ok: true, latencyMs: Math.round(performance.now() - started), block: BigInt(blockHex) };
    } catch (e) {
      return { ...base, ok: false, error: e instanceof Error ? e.message : "probe failed" };
    }
  }

  /** Probe all endpoints, flag stale ones, update health cache. */
  async probeAll(): Promise<ProbeResult[]> {
    const results = await Promise.all(this.network.rpc.map((c) => this.probe(c)));
    const maxBlock = results.reduce((m, r) => (r.ok && r.block !== undefined && r.block > m ? r.block : m), 0n);
    const out = results.map((r) =>
      r.ok && r.block !== undefined && maxBlock - r.block > MAX_STALE_BLOCKS
        ? { ...r, ok: false, error: `stale by ${maxBlock - r.block} blocks` }
        : r,
    );
    for (const r of out) {
      const s = this.state.get(r.id);
      if (!s) continue;
      s.lastProbe = r;
      if (r.ok) {
        s.failures = 0;
        s.openUntil = 0;
      }
    }
    return out;
  }

  lastProbes(): ProbeResult[] {
    return this.network.rpc.map(
      (c) =>
        this.state.get(c.id)?.lastProbe ?? { id: c.id, label: c.label, ok: false, error: "not measured", checkedAt: 0 },
    );
  }

  /** Healthy endpoints, fastest first. Unmeasured endpoints keep configured order (official first). */
  ordered(now = Date.now()): RpcCandidate[] {
    const usable = this.network.rpc.filter((c) => {
      const s = this.state.get(c.id);
      return !!s && s.openUntil <= now && s.lastProbe?.ok !== false;
    });
    const rank = (c: RpcCandidate) => this.state.get(c.id)?.lastProbe?.latencyMs ?? Number.MAX_SAFE_INTEGER - 1;
    const measured = usable.filter((c) => this.state.get(c.id)?.lastProbe?.ok);
    const unmeasured = usable.filter((c) => !this.state.get(c.id)?.lastProbe);
    measured.sort((a, b) => rank(a) - rank(b));
    return [...measured, ...unmeasured];
  }

  private recordFailure(id: string): void {
    const s = this.state.get(id);
    if (!s) return;
    s.failures += 1;
    if (s.failures >= BREAKER_THRESHOLD) s.openUntil = Date.now() + BREAKER_COOLDOWN_MS;
  }

  /** Read-only JSON-RPC with dedup, bounded retries, jitter and same-chain failover. */
  request(method: string, params: unknown[] = []): Promise<unknown> {
    if (!READ_ONLY.has(method)) {
      return Promise.reject(new Error(`RpcPool refuses state-changing or unknown method ${method}; use the wallet`));
    }
    const key = `${this.network.chainId}:${method}:${JSON.stringify(params)}`;
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const p = this.requestUncached(method, params).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  private async requestUncached(method: string, params: unknown[]): Promise<unknown> {
    let endpoints = this.ordered();
    if (endpoints.length === 0) {
      // every breaker open: try the official endpoint once rather than hard-failing
      endpoints = this.network.rpc.filter((c) => c.kind === "official");
    }
    let lastErr: unknown;
    for (let attempt = 0; attempt < Math.min(endpoints.length, 3); attempt++) {
      const c = endpoints[attempt];
      try {
        const result = await rawRpc(c.url, method, params, this.f);
        const s = this.state.get(c.id);
        if (s) s.failures = 0;
        return result;
      } catch (e) {
        lastErr = e;
        // -32014: backend has not imported the block yet; brief backoff, retry is safe
        const transient = e instanceof JsonRpcError ? e.code === -32014 : true;
        if (!transient) throw e;
        this.recordFailure(c.id);
        await new Promise((r) => setTimeout(r, 150 * 2 ** attempt + Math.random() * 100));
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("All RPC endpoints failed");
  }
}

const pools = new Map<number, RpcPool>();
export function getPool(network: NetworkConfig): RpcPool {
  let p = pools.get(network.chainId);
  if (!p) {
    p = new RpcPool(network);
    pools.set(network.chainId, p);
  }
  return p;
}
