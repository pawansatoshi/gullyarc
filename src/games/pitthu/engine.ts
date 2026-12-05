/**
 * Pitthu / Lagori: knock down seven stacked stones with a ball, then rebuild the stack
 * before the defender tags you. Deterministic inputs: throws (aim offset, power) and
 * a rebuild time in milliseconds measured by the client and bounds-checked here.
 */
import { clamp, isInt, roundRng, type Difficulty, type ReplayResult } from "../core";

export const PITTHU_RULES_VERSION = "pitthu-1.0.0";
export const STONES = 7;
export const ROUNDS = 3;
export const THROWS_PER_ROUND = 3;
export const DISTANCE = 6; // metres to the stack
const STACK_RADIUS = 0.45;
const POWER_TO_REACH = 0.105; // metres per power point
const REACH_TOL: Record<Difficulty, number> = { easy: 1.4, medium: 0.9, hard: 0.55 };
const ARM_SHAKE: Record<Difficulty, number> = { easy: 0.05, medium: 0.12, hard: 0.22 };
/** Defender tag time range in ms (shorter = harder). */
const TAG_MS: Record<Difficulty, [number, number]> = { easy: [9000, 12000], medium: [6500, 9000], hard: [4800, 6800] };
/** Fastest believable time to rebuild one stone. Anything quicker is rejected as impossible. */
export const MIN_MS_PER_STONE = 180;

export type PitthuInput =
  | { k: "throw"; aim: number; power: number } // aim -30..30 degrees, power 1..100
  | { k: "rebuild"; ms: number };

export interface ThrowResult {
  hit: boolean;
  knocked: number;
  lateral: number;
  reach: number;
}

export function validateInput(i: PitthuInput): boolean {
  if (!i || typeof i !== "object") return false;
  if (i.k === "throw") return isInt(i.aim, -30, 30) && isInt(i.power, 1, 100);
  if (i.k === "rebuild") return isInt(i.ms, 1, 120000);
  return false;
}

export function simulateThrow(seed: number, round: number, throwIdx: number, difficulty: Difficulty, aim: number, power: number): ThrowResult {
  const rnd = roundRng(seed, round * 10 + throwIdx);
  const shake = (rnd() - 0.5) * 2 * ARM_SHAKE[difficulty] * DISTANCE;
  const lateral = DISTANCE * Math.tan((aim * Math.PI) / 180) + shake;
  const reach = power * POWER_TO_REACH;
  const reachErr = reach - DISTANCE;
  const tol = REACH_TOL[difficulty];
  const hit = Math.abs(lateral) < STACK_RADIUS && Math.abs(reachErr) < tol;
  if (!hit) return { hit: false, knocked: 0, lateral, reach };
  const e = Math.min(1, Math.hypot(lateral / STACK_RADIUS, reachErr / tol) / Math.SQRT2);
  return { hit: true, knocked: Math.max(1, STONES - Math.floor(e * 6)), lateral, reach };
}

export function tagTime(seed: number, round: number, difficulty: Difficulty): number {
  const [lo, hi] = TAG_MS[difficulty];
  return Math.round(lo + roundRng(seed, 900 + round)() * (hi - lo));
}

export interface RoundSummary {
  knocked: number;
  rebuilt: boolean;
  points: number;
  throwsUsed: number;
}

/** Ranked solo challenge. Inputs per round: throws until one hits (or 3 miss), then one rebuild if it hit. */
export function replayRanked(difficulty: Difficulty, seed: number, inputs: unknown[]): ReplayResult & { rounds: RoundSummary[] } {
  const bad = (reason: string) => ({ valid: false, reason, score: 0, accuracy: 0, rulesVersion: PITTHU_RULES_VERSION, rounds: [] as RoundSummary[] });
  if (!Array.isArray(inputs) || inputs.length > ROUNDS * (THROWS_PER_ROUND + 1)) return bad("too many inputs");
  let cursor = 0;
  let score = 0;
  let hits = 0;
  let thrown = 0;
  const rounds: RoundSummary[] = [];
  for (let r = 0; r < ROUNDS; r++) {
    let knocked = 0;
    let used = 0;
    for (let t = 0; t < THROWS_PER_ROUND && knocked === 0; t++) {
      const i = inputs[cursor++] as PitthuInput | undefined;
      if (!i || !validateInput(i) || i.k !== "throw") return bad(`expected throw in round ${r + 1}`);
      used++;
      thrown++;
      knocked = simulateThrow(seed, r, t, difficulty, i.aim, i.power).knocked;
    }
    let rebuilt = false;
    let points = knocked * 10;
    if (knocked > 0) {
      hits++;
      const i = inputs[cursor++] as PitthuInput | undefined;
      if (!i || !validateInput(i) || i.k !== "rebuild") return bad(`expected rebuild in round ${r + 1}`);
      if (i.ms < knocked * MIN_MS_PER_STONE) return bad("impossible rebuild time");
      const tag = tagTime(seed, r, difficulty);
      rebuilt = i.ms < tag;
      if (rebuilt) points += 30 + Math.round(((tag - i.ms) / tag) * 40);
    }
    score += points;
    rounds.push({ knocked, rebuilt, points, throwsUsed: used });
  }
  if (cursor !== inputs.length) return bad("trailing inputs");
  return { valid: true, score, accuracy: thrown ? Math.round((hits / thrown) * 100) : 0, rulesVersion: PITTHU_RULES_VERSION, rounds };
}

/** Computer thrower for versus mode, with difficulty-based error. */
export function botThrow(difficulty: Difficulty, rnd: () => number): { aim: number; power: number } {
  const e = { easy: 6, medium: 3, hard: 1 }[difficulty];
  return {
    aim: Math.round(clamp((rnd() - 0.5) * 2 * e, -30, 30)),
    power: Math.round(clamp(DISTANCE / POWER_TO_REACH + (rnd() - 0.5) * 2 * e * 4, 1, 100)),
  };
}

export function botRebuildMs(difficulty: Difficulty, knocked: number, rnd: () => number): number {
  const per = { easy: 1500, medium: 1100, hard: 800 }[difficulty];
  return Math.round(knocked * per * (0.8 + rnd() * 0.5));
}
