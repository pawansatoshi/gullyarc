/**
 * Gilli Danda: launch the gilli, strike it with the danda, score distance and accuracy.
 * Deterministic: the seed fixes the wind and target zone of each round. A round input is
 * a quantized strike: timing on a 0..1000 meter, power 1..100 and launch angle 10..80 degrees.
 */
import { clamp, isInt, roundRng, type Difficulty, type ReplayResult } from "../core";

export const GILLI_RULES_VERSION = "gilli-danda-1.0.0";
export const GILLI_ROUNDS = 5;
export const SWEET_SPOT = 500;
/** Half-width of the timing window that still produces a strike (meter units). */
export const TIMING_WINDOW: Record<Difficulty, number> = { easy: 420, medium: 280, hard: 170 };
/** Cursor speed of the timing meter (full sweeps per second). */
export const METER_SPEED: Record<Difficulty, number> = { easy: 0.7, medium: 1.0, hard: 1.5 };
const WIND_SCALE: Record<Difficulty, number> = { easy: 0.4, medium: 1, hard: 1.8 };
const ZONE_RADIUS: Record<Difficulty, number> = { easy: 3.2, medium: 2.4, hard: 1.6 };

export interface GilliInput {
  timing: number; // 0..1000
  power: number; // 1..100
  angle: number; // 10..80
}

export interface GilliRound {
  wind: number; // m/s^2, + helps carry
  target: number; // metres to the centre of the bonus zone
  zone: number;
}

export interface GilliRoundResult {
  quality: number; // 0..1 timing quality
  distance: number; // metres, 0 on a miss
  inZone: boolean;
  points: number;
  path: Array<[number, number]>; // sampled trajectory for animation
}

export function roundSetup(seed: number, round: number, difficulty: Difficulty): GilliRound {
  const rnd = roundRng(seed, round);
  const wind = (rnd() - 0.5) * 2 * WIND_SCALE[difficulty];
  const target = 14 + Math.floor(rnd() * 18) + round * 1.5;
  return { wind, target, zone: ZONE_RADIUS[difficulty] };
}

export function validateInput(i: GilliInput): boolean {
  return isInt(i?.timing, 0, 1000) && isInt(i?.power, 1, 100) && isInt(i?.angle, 10, 80);
}

export function timingQuality(timing: number, difficulty: Difficulty): number {
  return clamp(1 - Math.abs(timing - SWEET_SPOT) / TIMING_WINDOW[difficulty], 0, 1);
}

/** Simulate a single strike. A timing outside the window is a whiff: the gilli drops at your feet. */
export function simulateStrike(setup: GilliRound, input: GilliInput, difficulty: Difficulty): GilliRoundResult {
  if (!validateInput(input)) throw new Error("Invalid strike input");
  const q = timingQuality(input.timing, difficulty);
  if (q <= 0) return { quality: 0, distance: 0, inZone: false, points: 0, path: [[0, 0.3]] };
  const speed = 6 + 17 * (input.power / 100) * (0.45 + 0.55 * q);
  const a = (input.angle * Math.PI) / 180;
  let x = 0;
  let y = 0.3;
  let vx = speed * Math.cos(a);
  let vy = speed * Math.sin(a);
  const dt = 1 / 240;
  const path: Array<[number, number]> = [[x, y]];
  for (let s = 0; s < 240 * 12; s++) {
    const drag = 0.12;
    vx += (setup.wind - drag * vx) * dt;
    vy += (-9.8 - drag * vy) * dt;
    x += vx * dt;
    y += vy * dt;
    if (s % 8 === 0) path.push([x, Math.max(0, y)]);
    if (y <= 0) break;
  }
  const distance = Math.max(0, x);
  const inZone = Math.abs(distance - setup.target) <= setup.zone;
  const points = Math.round(distance * 10) + (q >= 0.9 ? 20 : 0) + (inZone ? 40 : 0);
  path.push([distance, 0]);
  return { quality: q, distance, inZone, points, path };
}

/** Ranked solo challenge: five rounds, one strike per round. */
export function replayRanked(difficulty: Difficulty, seed: number, inputs: unknown[]): ReplayResult {
  const bad = (reason: string): ReplayResult => ({ valid: false, reason, score: 0, accuracy: 0, rulesVersion: GILLI_RULES_VERSION });
  if (!Array.isArray(inputs) || inputs.length !== GILLI_ROUNDS) return bad("wrong number of strikes");
  let score = 0;
  let qSum = 0;
  for (let r = 0; r < GILLI_ROUNDS; r++) {
    const i = inputs[r] as GilliInput;
    if (!validateInput(i)) return bad(`invalid strike ${r + 1}`);
    const res = simulateStrike(roundSetup(seed, r, difficulty), i, difficulty);
    score += res.points;
    qSum += res.quality;
  }
  return { valid: true, score, accuracy: Math.round((qSum / GILLI_ROUNDS) * 100), rulesVersion: GILLI_RULES_VERSION };
}

/** Computer opponent: picks a strike with difficulty-based error on timing and power. */
export function botStrike(difficulty: Difficulty, rnd: () => number): GilliInput {
  const err = { easy: 220, medium: 120, hard: 50 }[difficulty];
  return {
    timing: Math.round(clamp(SWEET_SPOT + (rnd() - 0.5) * 2 * err, 0, 1000)),
    power: Math.round(clamp(60 + rnd() * 40, 1, 100)),
    angle: Math.round(clamp(40 + (rnd() - 0.5) * 16, 10, 80)),
  };
}
