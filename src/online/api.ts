/**
 * Thin API client. Every call carries the chain id explicitly; the server validates it against the
 * operation and its own configuration and rejects anything that does not match.
 */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string; code?: string };

export async function apiCall<T>(
  path: string,
  opts: { method?: "GET" | "POST"; chainId: number; body?: Record<string, unknown>; query?: Record<string, string | number | undefined>; signal?: AbortSignal },
): Promise<ApiResult<T>> {
  const q = new URLSearchParams({ chainId: String(opts.chainId) });
  for (const [k, v] of Object.entries(opts.query ?? {})) if (v !== undefined && v !== "") q.set(k, String(v));
  q.set("route", path);
  try {
    const res = await fetch(`/api/gateway?${q}`, {
      method: opts.method ?? "GET",
      credentials: "same-origin",
      headers: opts.method === "POST" ? { "content-type": "application/json", "x-requested-with": "gullyarc" } : undefined,
      body: opts.method === "POST" ? JSON.stringify({ ...opts.body, chainId: opts.chainId }) : undefined,
      signal: opts.signal,
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* non-JSON error page (for example no API deployed) */
    }
    if (!res.ok) {
      const j = json as { error?: string; code?: string } | null;
      return { ok: false, status: res.status, error: j?.error ?? (res.status === 404 ? "The online API is not available on this deployment." : `Request failed (${res.status})`), code: j?.code };
    }
    return { ok: true, data: json as T };
  } catch (e) {
    if ((e as Error).name === "AbortError") return { ok: false, status: 0, error: "aborted" };
    return { ok: false, status: 0, error: "Network error. Check your connection and retry." };
  }
}

export interface ServerStatus {
  chainId: number;
  db: "connected" | "not-configured" | "error";
  auth: "ready" | "not-configured";
  rewardSigner: "address-only" | "not-configured";
  maintenance: boolean;
  halted: boolean;
  time: string;
}

export interface Challenge {
  id: string;
  seed: number;
  game: string;
  difficulty: string;
  expiresAt: string;
  rulesVersion: string;
  tournamentId?: string;
}

export interface SubmitResult {
  matchId: string;
  score: number;
  accuracy: number;
  status: "verified" | "rejected";
  rank?: number;
  reason?: string;
}

export interface LeaderRow {
  rank: number;
  address: string;
  username: string | null;
  avatar: string | null;
  region: string | null;
  score: number;
  accuracy: number;
  matches: number;
  at: string;
}
