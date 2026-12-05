import type { IncomingMessage, ServerResponse } from "node:http";
import { handle } from "./routes";
import { dbConfigured } from "./db";
import { ensureMigrated } from "./migrate";
import type { ApiReq } from "./http";

/** Converts a Node request into the framework-free ApiReq and writes the ApiRes back. Used by Vercel and the local dev server. */
export async function nodeHandler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://local");
  const rawPath = url.pathname.replace(/^\/api\/?/, "");
  // Stable single-segment gateway for platforms that do not route nested catch-all paths.
  const routed = rawPath === "gateway" ? url.searchParams.get("route") : rawPath;
  const path = routed && /^[a-z][a-z0-9-]*(?:\/[a-z][a-z0-9-]*)*$/.test(routed) ? routed : "";
  const query: Record<string, string> = {};
  url.searchParams.forEach((v, k) => (query[k] = v));
  let body: unknown = req.body;
  if (body === undefined && req.method === "POST") {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const ch of req) {
      size += (ch as Buffer).length;
      if (size > 200_000) {
        res.statusCode = 413;
        res.end(JSON.stringify({ error: "Request too large." }));
        return;
      }
      chunks.push(ch as Buffer);
    }
    try {
      body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    } catch {
      res.statusCode = 400;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: "Invalid JSON." }));
      return;
    }
  }
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v.join(",") : v;
  const ip = (headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "unknown").split(",")[0].trim();
  const apiReq: ApiReq = { method: req.method ?? "GET", path, query, headers, body: body ?? {}, ip };
  try {
    if (dbConfigured()) await ensureMigrated();
  } catch (e) {
    console.error("migration failed", (e as Error).message);
    res.statusCode = 503;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ error: "The database could not be prepared.", code: "db-migrate" }));
    return;
  }
  const out = await handle(apiReq);
  res.statusCode = out.status;
  for (const [k, v] of Object.entries(out.headers ?? {})) res.setHeader(k, v);
  if (out.cookies?.length) res.setHeader("set-cookie", out.cookies);
  if (typeof out.body === "string") {
    res.end(out.body);
  } else {
    res.setHeader("content-type", "application/json; charset=utf-8");
    res.end(JSON.stringify(out.body));
  }
}
