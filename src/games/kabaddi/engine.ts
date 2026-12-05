/**
 * Kabaddi (simplified 2D court). One raid at a time on a fixed 30 Hz step.
 * Raider role: you run into the defenders' half, tag defenders, and get back across the
 * midline before the raid timer ends and before enough defenders pin you.
 * Defender role: you steer the captain while a computer raider attacks.
 * Everything is deterministic from (seed, raidIndex, difficulty, recorded inputs).
 */
import { clamp, isInt, roundRng, type Difficulty, type ReplayResult } from "../core";

export const KABADDI_RULES_VERSION = "kabaddi-1.0.0";
export const COURT_W = 20;
export const COURT_H = 10;
export const MID = 10;
export const TICKS_PER_SEC = 30;
export const RAID_TICKS = 30 * TICKS_PER_SEC; // raid timer: 30 seconds
export const RAIDS = 4;
const RAIDER_SPEED = 4.6;
const TAG_REACH = 1.35;
const TACKLE_R = 1.05;
const HOLD_TICKS = 12;
const DEFENDER_SPEED: Record<Difficulty, number> = { easy: 2.3, medium: 3.0, hard: 3.7 };
const TACKLERS_NEEDED: Record<Difficulty, number> = { easy: 3, medium: 2, hard: 2 };
const DETECT_R: Record<Difficulty, number> = { easy: 4.5, medium: 6, hard: 8 };

export interface KInput {
  t: number; // tick the input takes effect (0..RAID_TICKS)
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
  tag?: boolean; // raider: tag attempt. defender: grab attempt.
}

export type Role = "raider" | "defender";

export interface Pt {
  x: number;
  y: number;
}

export interface RaidFrame {
  raider: Pt;
  defenders: Array<Pt & { out: boolean }>;
  tick: number;
}

export interface RaidResult {
  role: Role;
  tags: number;
  caught: boolean;
  crossedIn: boolean;
  safe: boolean;
  ticks: number;
  raiderPoints: number;
  defenderPoints: number;
  frames: RaidFrame[]; // every 3rd tick
}

export function validateInputs(inputs: KInput[]): boolean {
  if (!Array.isArray(inputs) || inputs.length > 400) return false;
  let last = -1;
  for (const i of inputs) {
    if (!isInt(i?.t, 0, RAID_TICKS) || i.t < last) return false;
    if (![-1, 0, 1].includes(i.dx) || ![-1, 0, 1].includes(i.dy)) return false;
    if (i.tag !== undefined && typeof i.tag !== "boolean") return false;
    last = i.t;
  }
  return true;
}

function formation(seed: number, raid: number): Array<Pt & { out: boolean; home: Pt }> {
  const rnd = roundRng(seed, 40 + raid);
  const base: Pt[] = [{ x: 13.2, y: 2 }, { x: 15, y: 4 }, { x: 15, y: 6 }, { x: 13.2, y: 8 }];
  return base.map((b) => {
    const p = { x: b.x + (rnd() - 0.5), y: b.y + (rnd() - 0.5) };
    return { ...p, out: false, home: { ...p } };
  });
}

function moveToward(p: Pt, target: Pt, speed: number, dt: number): void {
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  const s = Math.min(d, speed * dt);
  p.x += (dx / d) * s;
  p.y += (dy / d) * s;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** Simulate one raid. For role "defender" the inputs steer defender 0 (the captain) and a bot raider attacks. */
export function simulateRaid(role: Role, difficulty: Difficulty, seed: number, raid: number, inputs: KInput[]): RaidResult {
  if (!validateInputs(inputs)) throw new Error("Invalid kabaddi inputs");
  const dt = 1 / TICKS_PER_SEC;
  const defs = formation(seed, raid);
  const raider: Pt = { x: MID - 1, y: COURT_H / 2 };
  const vd = DEFENDER_SPEED[difficulty];
  const need = TACKLERS_NEEDED[difficulty];
  const detect = DETECT_R[difficulty];
  const rnd = roundRng(seed, 70 + raid);
  let tags = 0;
  let crossedIn = false;
  let caught = false;
  let safe = false;
  let hold = 0;
  let grab = 0; // ticks the captain's grab counts as an extra tackler
  let cur = { dx: 0, dy: 0 };
  let idx = 0;
  let tick = 0;
  let botTarget = -1;
  let botDelay = 0;
  const frames: RaidFrame[] = [];
  const botMaxTags = { easy: 1, medium: 2, hard: 3 }[difficulty];
  const botSpeed = { easy: 3.6, medium: 4.2, hard: 5 }[difficulty];
  const botReact = { easy: 14, medium: 8, hard: 4 }[difficulty];
  let botRetreat = false;

  for (; tick < RAID_TICKS; tick++) {
    let tagNow = false;
    while (idx < inputs.length && inputs[idx].t <= tick) {
      cur = { dx: inputs[idx].dx, dy: inputs[idx].dy };
      if (inputs[idx].t === tick && inputs[idx].tag) tagNow = true;
      idx++;
    }

    if (role === "raider") {
      const n = Math.hypot(cur.dx, cur.dy) || 1;
      raider.x = clamp(raider.x + (cur.dx / n) * RAIDER_SPEED * dt, 0, COURT_W);
      raider.y = clamp(raider.y + (cur.dy / n) * RAIDER_SPEED * dt, 0, COURT_H);
      if (tagNow) {
        const t = defs.filter((d) => !d.out && dist(d, raider) <= TAG_REACH).sort((a, b) => dist(a, raider) - dist(b, raider))[0];
        if (t) {
          t.out = true;
          tags++;
        }
      }
    } else {
      // computer raider
      if (botTarget < 0 && !botRetreat) {
        const live = defs.map((d, i) => ({ d, i })).filter((o) => !o.d.out);
        live.sort((a, b) => dist(a.d, raider) - dist(b.d, raider));
        botTarget = live.length ? live[Math.floor(rnd() * Math.min(2, live.length))].i : -1;
        if (botTarget < 0) botRetreat = true;
      }
      if (botRetreat || tags >= botMaxTags || tick > RAID_TICKS * 0.55) {
        botRetreat = true;
        moveToward(raider, { x: MID - 1.2, y: raider.y }, botSpeed, dt);
      } else if (botTarget >= 0) {
        const t = defs[botTarget];
        if (t.out) botTarget = -1;
        else if (dist(t, raider) <= TAG_REACH) {
          botDelay++;
          if (botDelay >= botReact) {
            t.out = true;
            tags++;
            botTarget = -1;
            botDelay = 0;
          }
        } else moveToward(raider, t, botSpeed, dt);
      }
      // captain steering
      const c = defs[0];
      const n = Math.hypot(cur.dx, cur.dy) || 1;
      c.x = clamp(c.x + (cur.dx / n) * vd * 1.15 * dt, MID + 0.2, COURT_W);
      c.y = clamp(c.y + (cur.dy / n) * vd * 1.15 * dt, 0, COURT_H);
      if (tagNow && dist(c, raider) <= 1.5 && grab === 0) grab = 24;
    }

    if (raider.x > MID + 0.05) crossedIn = true;

    // computer defenders chase when the raider is close to or inside their half
    for (let i = role === "defender" ? 1 : 0; i < defs.length; i++) {
      const d = defs[i];
      if (d.out) continue;
      const engaged = raider.x > MID - 1.5 && dist(d.home, raider) < detect;
      const target = engaged ? { x: Math.max(MID + 0.2, raider.x), y: raider.y } : d.home;
      moveToward(d, target, vd, dt);
      d.x = Math.max(MID + 0.2, d.x);
    }

    const near = defs.filter((d) => !d.out && dist(d, raider) <= TACKLE_R).length + (grab > 0 ? 1 : 0);
    if (grab > 0) grab--;
    hold = near >= need && raider.x > MID ? hold + 1 : Math.max(0, hold - 1);
    if (hold >= HOLD_TICKS) {
      caught = true;
      tick++;
      break;
    }
    if (crossedIn && raider.x < MID - 0.02) {
      safe = true;
      tick++;
      break;
    }
    if (tick % 3 === 0) frames.push({ raider: { ...raider }, defenders: defs.map((d) => ({ x: d.x, y: d.y, out: d.out })), tick });
  }
  if (!caught && !safe && raider.x > MID) caught = true; // timer expired inside their half
  frames.push({ raider: { ...raider }, defenders: defs.map((d) => ({ x: d.x, y: d.y, out: d.out })), tick });
  const raiderPoints = safe ? tags + (tags >= 3 ? 1 : 0) : 0;
  const defenderPoints = caught ? 1 : 0;
  return { role, tags, caught, crossedIn, safe, ticks: tick, raiderPoints, defenderPoints, frames };
}

/** Ranked solo challenge: four raids as the raider. */
export function replayRanked(difficulty: Difficulty, seed: number, inputs: unknown[]): ReplayResult {
  const bad = (reason: string): ReplayResult => ({ valid: false, reason, score: 0, accuracy: 0, rulesVersion: KABADDI_RULES_VERSION });
  if (!Array.isArray(inputs) || inputs.length !== RAIDS) return bad("wrong number of raids");
  let score = 0;
  let safeRaids = 0;
  for (let r = 0; r < RAIDS; r++) {
    const list = inputs[r] as KInput[];
    if (!validateInputs(list)) return bad(`invalid raid ${r + 1}`);
    const res = simulateRaid("raider", difficulty, seed, r, list);
    score += res.raiderPoints * 100;
    if (res.safe) {
      safeRaids++;
      score += 50 + Math.round(((RAID_TICKS - res.ticks) / TICKS_PER_SEC) * 2);
    }
  }
  return { valid: true, score, accuracy: Math.round((safeRaids / RAIDS) * 100), rulesVersion: KABADDI_RULES_VERSION };
}

/** Computer-controlled raider/defender captain inputs, used for demos and AI-vs-AI tests. */
export function botRaidInputs(difficulty: Difficulty, seed: number, raid: number): KInput[] {
  const out: KInput[] = [];
  const skill = { easy: 0.5, medium: 0.75, hard: 0.95 }[difficulty];
  const rnd = roundRng(seed ^ 0xbadc0de, raid);
  // go in, tag the nearest defender once, come back out
  out.push({ t: 0, dx: 1, dy: 0 });
  const steps = 60 + Math.floor(rnd() * 20);
  out.push({ t: steps, dx: 1, dy: rnd() < 0.5 ? -1 : 1 });
  out.push({ t: steps + 8, dx: 0, dy: 0, tag: rnd() < skill });
  out.push({ t: steps + 12, dx: -1, dy: 0 });
  return out;
}
