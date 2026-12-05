import { describe, expect, it } from "vitest";
import { mergeHistory, txKey, type TxRecord } from "./history";

const mk = (over: Partial<TxRecord>): TxRecord => ({
  key: "k",
  chainId: 5042002,
  account: "0xabc",
  hash: "0x1",
  direction: "out",
  counterparty: "0xdef",
  amount: 1n,
  status: "pending",
  kind: "usdc-transfer",
  source: "app",
  ...over,
});

describe("history", () => {
  it("keys include chain id so the same hash on two chains never collides", () => {
    expect(txKey(5042002, "0xAbC", "0xHASH", 1)).not.toBe(txKey(5042, "0xAbC", "0xHASH", 1));
  });
  it("drops app pending rows once the explorer indexed the same hash", () => {
    const app = [mk({ hash: "0xAA", timestamp: 1 })];
    const ex = [mk({ hash: "0xaa", source: "explorer", status: "confirmed", timestamp: 2 })];
    const merged = mergeHistory(app, ex);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe("explorer");
  });
  it("keeps unindexed app transactions", () => {
    const merged = mergeHistory([mk({ hash: "0xBB" })], []);
    expect(merged).toHaveLength(1);
  });
});
