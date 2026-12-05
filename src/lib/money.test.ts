import { describe, expect, it } from "vitest";
import { formatFeeUsdc, formatUsdc, gasTokenToUsdc, isAddress, parseUsdc, usdcToGasToken } from "./money";

describe("money", () => {
  it("parses valid USDC strings to 6-decimal integers", () => {
    expect(parseUsdc("1")).toBe(1_000_000n);
    expect(parseUsdc("0.000001")).toBe(1n);
    expect(parseUsdc("12.5")).toBe(12_500_000n);
  });
  it("rejects invalid or over-precise input", () => {
    expect(parseUsdc("")).toBeNull();
    expect(parseUsdc("-1")).toBeNull();
    expect(parseUsdc("1.0000001")).toBeNull();
    expect(parseUsdc("1e6")).toBeNull();
    expect(parseUsdc("abc")).toBeNull();
  });
  it("converts between native (18) and ERC-20 (6) views by exactly 10^12", () => {
    expect(usdcToGasToken(1_000_000n)).toBe(10n ** 18n);
    expect(gasTokenToUsdc(10n ** 18n)).toBe(1_000_000n);
    expect(gasTokenToUsdc(usdcToGasToken(123_456n))).toBe(123_456n);
  });
  it("formats amounts without floats", () => {
    expect(formatUsdc(1_234_567_890n)).toBe("1,234.56789");
    expect(formatUsdc(0n)).toBe("0.00");
    expect(formatUsdc(5_000_000n)).toBe("5.00");
  });
  it("rounds fees up", () => {
    expect(formatFeeUsdc(1n)).toBe("0.000001");
    expect(formatFeeUsdc(10n ** 12n)).toBe("0.000001");
  });
  it("validates addresses", () => {
    expect(isAddress("0x3600000000000000000000000000000000000000")).toBe(true);
    expect(isAddress("0x123")).toBe(false);
  });
});
