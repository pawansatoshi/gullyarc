/**
 * Integer-only USDC math. On Arc the native gas view has 18 decimals and the
 * ERC-20 view has 6 decimals: the same pool of money, differing by 10^12.
 * Never use floats for money.
 */
export const USDC_DECIMALS = 6;
export const NATIVE_DECIMALS = 18;
const SCALE = 10n ** BigInt(NATIVE_DECIMALS - USDC_DECIMALS);

/** Native (18 decimals) -> ERC-20 view (6 decimals), truncating dust. */
export function gasTokenToUsdc(native: bigint): bigint {
  return native / SCALE;
}

/** ERC-20 view (6 decimals) -> native (18 decimals). */
export function usdcToGasToken(usdc: bigint): bigint {
  return usdc * SCALE;
}

/** Parse a user-typed decimal string into 6-decimal base units. Returns null if invalid. */
export function parseUsdc(input: string): bigint | null {
  const s = input.trim();
  if (!/^\d+(\.\d{0,6})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * 10n ** 6n + BigInt(frac.padEnd(6, "0"));
}

/** Format base units with a given number of decimals, trimming trailing zeros (min `minFrac`). */
export function formatUnits(value: bigint, decimals: number, minFrac = 2, maxFrac = decimals): string {
  const neg = value < 0n;
  const v = neg ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = v / base;
  let frac = (v % base).toString().padStart(decimals, "0");
  frac = frac.slice(0, maxFrac).replace(/0+$/, "");
  if (frac.length < minFrac) frac = frac.padEnd(minFrac, "0");
  const w = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${w}${frac ? "." + frac : ""}`;
}

export function formatUsdc(value: bigint, maxFrac = 6): string {
  return formatUnits(value, USDC_DECIMALS, 2, maxFrac);
}

/** Format a native-view (18 decimals) fee as USDC, rounding UP to 6 decimals so we never under-state a fee. */
export function formatFeeUsdc(nativeWei: bigint): string {
  const usdc = (nativeWei + SCALE - 1n) / SCALE;
  return formatUsdc(usdc);
}

export function isAddress(a: string): a is `0x${string}` {
  return /^0x[0-9a-fA-F]{40}$/.test(a);
}

export function shortAddress(a: string): string {
  return a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}
