/**
 * Lattu (spinning top): pull the string, release at the right moment, then keep the top
 * balanced with left/right nudges while its spin decays. Deterministic fixed-step physics
 * (60 Hz). A launch has pull strength, release timing and tilt; balance taps are frame-stamped.
 */
import { clamp, isInt, roundRng, type Difficulty, type ReplayResult } from "../core";

export const LATTU_RULES_VERSION = "lattu-1.0.0";
export const ATTEMPTS = 3;
export const FPS = 60;
export const MAX_FRAMES = 40 * FPS;
export const SWEET_RELEASE = 500;
const RELEASE_WINDOW: Record<Difficulty, number> = { easy: 420, medium: 300, hard: 190 };
const WOBBLE_NOISE: Record<Difficulty, number> = { easy: 0.35, medium: 0.7, hard: 1.2 };
const OMEGA_STABLE = 38; // rad/s above which spin self-stabilises
const OMEGA_MIN = 9;
const FALL_ANGLE = 0.85;
const NUDGE = 0.32;
export const MIN_TAP_GAP = 6; // frames

export interface Launch {
  pull: number; // 1..100
  release: number; // 0..1000
  tilt: number; // -50..50
}
export interface Tap {
  f: number; // frame 0..MAX_FRAMES
  dir: -1 | 1;
}
export interface LattuInput {
  launch: Launch;
  taps: Tap[];
}

export interface AttemptResult {
  seconds: number;
  frames: number;
  fell: boolean;
  avgTilt: number;
  points: number;
  omega0: number;
  /** sampled [frame, tilt, omega] for rendering */
  trace: Array<[number, number, number]>;
}

export function validateInput(i: LattuInput): boolean {
  if (!i || !i.launch || !Array.isArray(i.taps)) return false;
  const { pull, release, tilt } = i.launch;
  if (!isInt(pull, 1, 100) || !isInt(release, 0, 1000) || !isInt(tilt, -50, 50)) return false;
  if (i.taps.length > 160) return false;
  let last = -1000;
  for (const t of i.taps) {
    if (!isInt(t?.f, 0, MAX_FRAMES) || (t.dir !== -1 && t.dir !== 1)) return false;
    if (t.f < last + MIN_TAP_GAP) return false; // sorted, rate limited
    last = t.f;
  }
  return true;
}

export function releaseQuality(release: number, difficulty: Difficulty): number {
  return clamp(1 - Math.abs(release - SWEET_RELEASE) / RELEASE_WINDOW[difficulty], 0.05, 1);
}

export function simulateAttempt(seed: number, attempt: number, difficulty: Difficulty, input: LattuInput): AttemptResult {
  if (!validateInput(input)) throw new Error("Invalid lattu input");
  const rnd = roundRng(seed, attempt);
  const q = releaseQuality(input.launch.release, difficulty);
  const omega0 = 14 + 40 * (input.launch.pull / 100) * q;
  let omega = omega0;
  let th = (input.launch.tilt / 100) * 0.5 + (rnd() - 0.5) * 0.08;
  let thd = 0;
  const noiseAmp = WOBBLE_NOISE[difficulty];
  // pre-draw a gust schedule so replay does not depend on call order
  const gusts: number[] = [];
  for (let k = 0; k < Math.ceil(MAX_FRAMES / 30) + 1; k++) gusts.push((rnd() - 0.5) * 2 * noiseAmp);
  const trace: AttemptResult["trace"] = [];
  const taps = new Map(input.taps.map((t) => [t.f, t.dir]));
  let frames = 0;
  let tiltSum = 0;
  let fell = false;
  const dt = 1 / FPS;
  for (; frames < MAX_FRAMES; frames++) {
    const tap = taps.get(frames);
    if (tap) thd += tap * NUDGE; // a nudge pushes the top's lean toward `dir`
    const stability = 1 - omega / OMEGA_STABLE; // >0 unstable, <0 restoring
    const gust = gusts[Math.floor(frames / 30)];
    const acc = 14 * stability * th + gust * 1.1 - 1.6 * thd;
    thd += acc * dt;
    th += thd * dt;
    omega *= Math.exp(-0.055 * dt * (1 + Math.abs(th) * 2));
    tiltSum += Math.abs(th);
    if (frames % 6 === 0) trace.push([frames, th, omega]);
    if (Math.abs(th) > FALL_ANGLE || omega < OMEGA_MIN) {
      fell = true;
      break;
    }
  }
  const seconds = frames / FPS;
  const avgTilt = frames ? tiltSum / frames : 0;
  const points = Math.round(seconds * 10 + (1 - clamp(avgTilt / 0.4, 0, 1)) * 30);
  trace.push([frames, th, omega]);
  return { seconds, frames, fell, avgTilt, points, omega0, trace };
}

export function replayRanked(difficulty: Difficulty, seed: number, inputs: unknown[]): ReplayResult {
  const bad = (reason: string): ReplayResult => ({ valid: false, reason, score: 0, accuracy: 0, rulesVersion: LATTU_RULES_VERSION });
  if (!Array.isArray(inputs) || inputs.length !== ATTEMPTS) return bad("wrong number of attempts");
  let score = 0;
  let stab = 0;
  for (let a = 0; a < ATTEMPTS; a++) {
    const i = inputs[a] as LattuInput;
    if (!validateInput(i)) return bad(`invalid attempt ${a + 1}`);
    const r = simulateAttempt(seed, a, difficulty, i);
    score += r.points;
    stab += 1 - clamp(r.avgTilt / 0.4, 0, 1);
  }
  return { valid: true, score, accuracy: Math.round((stab / ATTEMPTS) * 100), rulesVersion: LATTU_RULES_VERSION };
}

/** Computer opponent: a good launch plus nudges that lean against the current tilt, with reaction error. */
export function botAttempt(seed: number, attempt: number, difficulty: Difficulty): LattuInput {
  const skill = { easy: 0.45, medium: 0.7, hard: 0.92 }[difficulty];
  const rnd = roundRng(seed ^ 0x51ed, attempt);
  const launch: Launch = {
    pull: Math.round(60 + skill * 38),
    release: Math.round(SWEET_RELEASE + (rnd() - 0.5) * (1 - skill) * 500),
    tilt: Math.round((rnd() - 0.5) * (1 - skill) * 60),
  };
  const taps: Tap[] = [];
  // greedy: simulate with taps chosen against the sign of tilt, every ~0.4 s, dropped with prob (1 - skill)
  let f = 12;
  while (f < MAX_FRAMES && taps.length < 150) {
    const probe = simulateAttempt(seed, attempt, difficulty, { launch, taps });
    const idx = Math.min(probe.trace.length - 1, Math.floor(f / 6));
    const tiltNow = probe.trace[idx]?.[1] ?? 0;
    if (probe.frames <= f) break;
    if (rnd() < skill && Math.abs(tiltNow) > 0.06) taps.push({ f, dir: tiltNow > 0 ? -1 : 1 });
    f += 24;
  }
  return { launch, taps };
}
