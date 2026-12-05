/**
 * Stapu / Hopscotch: throw a marker into the numbered box for the level, then hop through
 * the court on the beat. Six levels, three lives. Inputs per level: a throw (aim, power)
 * and, if it lands in the right box, six hop timing deviations in milliseconds.
 */
import { clamp, isInt, roundRng, type Difficulty, type ReplayResult } from "../core";

export const STAPU_RULES_VERSION = "stapu-1.0.0";
export const LEVELS = 6;
export const LIVES = 3;
export const HOPS = 6; // five boxes + the marker pickup
export const BOX_LEN = 1; // metres
const REACH_PER_POWER = 0.0685; // metres per power point: box n centre at power ~ (n - 0.5) / 0.0685
const AIM_WOBBLE: Record<Difficulty, number> = { easy: 6, medium: 13, hard: 22 };
export const HOP_TOLERANCE: Record<Difficulty, number> = { easy: 260, medium: 170, hard: 110 };
export const BEAT_MS: Record<Difficulty, number> = { easy: 700, medium: 560, hard: 440 };

export type StapuInput =
  | { k: "throw"; aim: number; power: number } // aim -50..50 (cm lateral at the box), power 1..100
  | { k: "hop"; devs: number[] }; // ms early(-)/late(+) per hop

export function validateInput(i: StapuInput): boolean {
  if (!i || typeof i !== "object") return false;
  if (i.k === "throw") return isInt(i.aim, -50, 50) && isInt(i.power, 1, 100);
  if (i.k === "hop") return Array.isArray(i.devs) && i.devs.length === HOPS && i.devs.every((d) => isInt(d, -600, 600));
  return false;
}

export interface ThrowOutcome {
  box: number; // 0 = missed the court, otherwise 1..6
  onLine: boolean;
  lateral: number;
  distance: number;
}

export function resolveThrow(seed: number, level: number, tries: number, difficulty: Difficulty, aim: number, power: number): ThrowOutcome {
  const rnd = roundRng(seed, level * 100 + tries);
  const wobble = (rnd() - 0.5) * 2 * (AIM_WOBBLE[difficulty] / 100); // metres
  const lateral = aim / 100 + wobble;
  const distance = power * REACH_PER_POWER;
  const inside = Math.abs(lateral) <= 0.5 && distance >= 0 && distance < LEVELS * BOX_LEN;
  const frac = distance - Math.floor(distance);
  const onLine = inside && (frac < 0.06 || frac > 0.94);
  return { box: inside ? Math.floor(distance / BOX_LEN) + 1 : 0, onLine, lateral, distance };
}

export interface LevelSummary {
  level: number;
  ok: boolean;
  hopScore: number;
  foul?: "missed-box" | "on-line" | "late-hop";
}

export function replayRanked(difficulty: Difficulty, seed: number, inputs: unknown[]): ReplayResult & { levels: LevelSummary[]; livesLeft: number } {
  const bad = (reason: string) => ({ valid: false, reason, score: 0, accuracy: 0, rulesVersion: STAPU_RULES_VERSION, levels: [] as LevelSummary[], livesLeft: 0 });
  if (!Array.isArray(inputs) || inputs.length > 80) return bad("too many inputs");
  let lives = LIVES;
  let level = 1;
  let tries = 0;
  let cursor = 0;
  let score = 0;
  let throws = 0;
  let good = 0;
  const levels: LevelSummary[] = [];
  const tol = HOP_TOLERANCE[difficulty];
  while (level <= LEVELS && lives > 0) {
    const t = inputs[cursor++] as StapuInput | undefined;
    if (!t) break; // run ended early (client stopped); score what was played
    if (!validateInput(t) || t.k !== "throw") return bad("expected a throw");
    throws++;
    tries++;
    const o = resolveThrow(seed, level, tries, difficulty, t.aim, t.power);
    if (o.box !== level || o.onLine) {
      lives--;
      levels.push({ level, ok: false, hopScore: 0, foul: o.onLine ? "on-line" : "missed-box" });
      continue;
    }
    good++;
    const h = inputs[cursor++] as StapuInput | undefined;
    if (!h || !validateInput(h) || h.k !== "hop") return bad("expected hops after a good throw");
    const worst = Math.max(...h.devs.map((d) => Math.abs(d)));
    if (worst > tol) {
      lives--;
      levels.push({ level, ok: false, hopScore: 0, foul: "late-hop" });
      continue;
    }
    const hopScore = Math.round(h.devs.reduce((s, d) => s + (1 - Math.abs(d) / tol) * 5, 0));
    score += 100 + hopScore;
    levels.push({ level, ok: true, hopScore });
    level++;
    tries = 0;
  }
  if (cursor < inputs.length) return bad("trailing inputs");
  if (level > LEVELS) score += lives * 50; // clean-run bonus
  return { valid: true, score, accuracy: throws ? Math.round((good / throws) * 100) : 0, rulesVersion: STAPU_RULES_VERSION, levels, livesLeft: lives };
}

export function botThrow(difficulty: Difficulty, level: number, rnd: () => number): { aim: number; power: number } {
  const e = { easy: 18, medium: 9, hard: 4 }[difficulty];
  return {
    aim: Math.round(clamp((rnd() - 0.5) * 2 * e, -50, 50)),
    power: Math.round(clamp(((level - 0.5) * BOX_LEN) / REACH_PER_POWER + (rnd() - 0.5) * 2 * (e / 4), 1, 100)),
  };
}

export function botHops(difficulty: Difficulty, rnd: () => number): number[] {
  const spread = { easy: 190, medium: 110, hard: 60 }[difficulty];
  return Array.from({ length: HOPS }, () => Math.round(clamp((rnd() - 0.5) * 2 * spread, -600, 600)));
}
