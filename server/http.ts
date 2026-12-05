export interface ApiReq {
  method: string;
  path: string; // without the /api prefix, no leading slash, e.g. "auth/nonce"
  query: Record<string, string>;
  headers: Record<string, string | undefined>;
  body: unknown;
  ip: string;
}

export interface ApiRes {
  status: number;
  body: unknown;
  cookies?: string[];
  headers?: Record<string, string>;
}

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = "error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const ok = (body: unknown, extra: Partial<ApiRes> = {}): ApiRes => ({ status: 200, body, ...extra });

export function cookieHeader(name: string, value: string, maxAgeSec: number, secure: boolean): string {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secure ? "; Secure" : ""}`;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

export function str(v: unknown, name: string, max = 200): string {
  if (typeof v !== "string" || v.length === 0 || v.length > max) throw new HttpError(400, `Invalid ${name}`, "bad-input");
  return v;
}

export function int(v: unknown, name: string, lo: number, hi: number): number {
  const n = typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < lo || n > hi) throw new HttpError(400, `Invalid ${name}`, "bad-input");
  return n;
}

export function oneOf<T extends string>(v: unknown, name: string, allowed: readonly T[]): T {
  if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) throw new HttpError(400, `Invalid ${name}`, "bad-input");
  return v as T;
}

export const isAddr = (a: unknown): a is string => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);

export function addr(v: unknown, name = "address"): string {
  if (!isAddr(v)) throw new HttpError(400, `Invalid ${name}`, "bad-input");
  return v.toLowerCase();
}
