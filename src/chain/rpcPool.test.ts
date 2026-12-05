import { describe, expect, it } from "vitest";
import { RpcPool } from "./rpcPool";
import { TESTNET } from "@/config/networks";
import type { NetworkConfig } from "@/config/types";

type Handler = (method: string) => unknown | Promise<unknown>;

function mockFetch(handlers: Record<string, Handler>): typeof fetch {
  return (async (url: string, init: { body: string }) => {
    const host = new URL(url).host;
    const body = JSON.parse(init.body) as { method: string };
    const h = handlers[host];
    if (!h) return new Response("no", { status: 500 });
    try {
      const r = await h(body.method);
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: r }), { status: 200 });
    } catch (e) {
      return new Response(String((e as Error).message), { status: 503 });
    }
  }) as unknown as typeof fetch;
}

const net: NetworkConfig = { ...TESTNET };
const hosts = {
  circle: "rpc.testnet.arc.io",
  quicknode: "rpc.quicknode.testnet.arc.io",
  drpc: "rpc.drpc.testnet.arc.io",
  blockdaemon: "rpc.blockdaemon.testnet.arc.io",
};

describe("RpcPool", () => {
  it("excludes wrong-chain endpoints and never fails over across chains", async () => {
    const f = mockFetch({
      [hosts.circle]: (m) => (m === "eth_chainId" ? "0x4cef52" : "0x100"),
      [hosts.quicknode]: (m) => (m === "eth_chainId" ? "0x1" : "0x100"),
      [hosts.drpc]: (m) => (m === "eth_chainId" ? "0x4cef52" : "0x100"),
      [hosts.blockdaemon]: (m) => (m === "eth_chainId" ? "0x4cef52" : "0x100"),
    });
    const pool = new RpcPool(net, f);
    const res = await pool.probeAll();
    expect(res.find((r) => r.id === "quicknode")?.ok).toBe(false);
    expect(res.find((r) => r.id === "quicknode")?.error).toMatch(/wrong chain/);
    expect(pool.ordered().map((c) => c.id)).not.toContain("quicknode");
  });

  it("flags stale endpoints by block freshness", async () => {
    const f = mockFetch({
      [hosts.circle]: (m) => (m === "eth_chainId" ? "0x4cef52" : "0x1000"),
      [hosts.quicknode]: (m) => (m === "eth_chainId" ? "0x4cef52" : "0x10"),
      [hosts.drpc]: (m) => (m === "eth_chainId" ? "0x4cef52" : "0x1000"),
      [hosts.blockdaemon]: (m) => (m === "eth_chainId" ? "0x4cef52" : "0x1000"),
    });
    const pool = new RpcPool(net, f);
    const res = await pool.probeAll();
    expect(res.find((r) => r.id === "quicknode")?.error).toMatch(/stale/);
  });

  it("fails over to the next same-chain endpoint on error", async () => {
    const f = mockFetch({
      [hosts.circle]: () => {
        throw new Error("down");
      },
      [hosts.quicknode]: () => "0x2a",
      [hosts.drpc]: () => "0x2a",
      [hosts.blockdaemon]: () => "0x2a",
    });
    const pool = new RpcPool(net, f);
    await expect(pool.request("eth_blockNumber")).resolves.toBe("0x2a");
  });

  it("refuses state-changing methods", async () => {
    const pool = new RpcPool(net, mockFetch({}));
    await expect(pool.request("eth_sendRawTransaction", ["0x00"])).rejects.toThrow(/refuses/);
  });

  it("deduplicates identical in-flight requests", async () => {
    let calls = 0;
    const f = mockFetch({
      [hosts.circle]: async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 20));
        return "0x1";
      },
    });
    const pool = new RpcPool(net, f);
    const [a, b] = await Promise.all([pool.request("eth_blockNumber"), pool.request("eth_blockNumber")]);
    expect(a).toBe("0x1");
    expect(b).toBe("0x1");
    expect(calls).toBe(1);
  });
});
