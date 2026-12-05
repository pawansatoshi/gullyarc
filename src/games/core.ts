import { mulberry32 } from "./kanche/engine";
export { mulberry32 };
export type { Difficulty } from "./kanche/engine";

export type GameId = "kanche" | "gilli-danda" | "pitthu" | "lattu" | "stapu" | "kabaddi";

/** Result of replaying a ranked solo attempt from its seed and recorded inputs. */
export interface ReplayResult {
  valid: boolean;
  reason?: string;
  score: number;
  /** 0..100 */
  accuracy: number;
  rulesVersion: string;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function isInt(v: unknown, lo: number, hi: number): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
}

/** Small seeded helper so every engine derives per-round randomness the same way. */
export function roundRng(seed: number, round: number): () => number {
  return mulberry32((seed ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0);
}
