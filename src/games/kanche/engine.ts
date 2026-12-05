/**
 * Kanche (Indian marbles) physics + rules. Pure, framework-free and deterministic:
 * the same seed and the same quantized shot list always produce the same result in
 * the same JS engine. A future server validator can import this module to replay a
 * submitted shot sequence. Rules version is part of every record.
 */
export const KANCHE_RULES_VERSION = "kanche-1.0.0";

export type Difficulty = "easy" | "medium" | "hard";

export const MARBLE_R = 0.05;
export const WALL_R = 0.95;
const DT = 1 / 240;
const FRICTION = 2.2; // exponential velocity decay per second
const STOP_SPEED = 0.012;
const RESTITUTION = 0.9;
const MAX_STEPS = 240 * 9;
export const MAX_SPEED = 3.0;

/** Ring radius the targets must leave to score. Smaller ring = easier. */
export const RING_RADIUS: Record<Difficulty, number> = { easy: 0.46, medium: 0.56, hard: 0.66 };

export const SCORE_OUT = 10;
export const SCORE_HIT = 2;
export const SCORE_PRECISION = 5;
export const PRECISION_RADIUS = 0.3;

export interface Marble {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  out: boolean;
}

export interface World {
  difficulty: Difficulty;
  ring: number;
  targets: Marble[];
  shooter: Marble;
}

/** A quantized, replayable input. angle in 1/1024 turns (0 = +x axis), power 0..100 integer. */
export interface Shot {
  angle: number;
  power: number;
}

export interface ShotResult {
  world: World;
  knockedOut: number;
  touched: boolean;
  precision: boolean;
  points: number;
  steps: number;
  /** Frames of positions sampled for animation (every 4th step), only if requested. */
  frames?: Array<{ shooter: [number, number]; targets: Array<[number, number, boolean]> }>;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shooterStart(ring: number): [number, number] {
  return [0, -(ring + 0.16)];
}

/** Build a fresh rack of seven marbles (centre + hex ring) with tiny seeded jitter. */
export function newRack(seed: number, difficulty: Difficulty): World {
  const rnd = mulberry32(seed);
  const ring = RING_RADIUS[difficulty];
  const targets: Marble[] = [{ id: 0, x: 0, y: 0, vx: 0, vy: 0, out: false }];
  const spacing = MARBLE_R * 2.08;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + (rnd() - 0.5) * 0.08;
    targets.push({ id: i + 1, x: Math.cos(a) * spacing, y: Math.sin(a) * spacing, vx: 0, vy: 0, out: false });
  }
  const [sx, sy] = shooterStart(ring);
  return { difficulty, ring, targets, shooter: { id: 100, x: sx, y: sy, vx: 0, vy: 0, out: false } };
}

export function cloneWorld(w: World): World {
  return {
    ...w,
    targets: w.targets.map((m) => ({ ...m })),
    shooter: { ...w.shooter },
  };
}

export function validateShot(s: Shot): boolean {
  return Number.isInteger(s.angle) && s.angle >= 0 && s.angle < 1024 && Number.isInteger(s.power) && s.power >= 1 && s.power <= 100;
}

/** Convert a pointer drag (pull back from the shooter) into a quantized shot. */
export function shotFromDrag(dx: number, dy: number, maxDrag: number): Shot | null {
  const len = Math.hypot(dx, dy);
  if (len < 0.01 * maxDrag) return null;
  // the shot flies opposite to the pull direction
  const ang = Math.atan2(-dy, -dx);
  const turns = ((ang / (2 * Math.PI)) % 1 + 1) % 1;
  return { angle: Math.floor(turns * 1024) % 1024, power: Math.max(1, Math.min(100, Math.round((len / maxDrag) * 100))) };
}

export function shotVelocity(s: Shot): [number, number] {
  const ang = (s.angle / 1024) * 2 * Math.PI;
  const sp = (s.power / 100) * MAX_SPEED;
  return [Math.cos(ang) * sp, Math.sin(ang) * sp];
}

function collide(a: Marble, b: Marble): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const min = MARBLE_R * 2;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min || d2 === 0) return false;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  const overlap = min - d;
  a.x -= (nx * overlap) / 2;
  a.y -= (ny * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.y += (ny * overlap) / 2;
  const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rv < 0) {
    const j = (-(1 + RESTITUTION) * rv) / 2; // equal masses
    a.vx -= j * nx;
    a.vy -= j * ny;
    b.vx += j * nx;
    b.vy += j * ny;
  }
  return true;
}

function wall(m: Marble): void {
  const d = Math.hypot(m.x, m.y);
  const lim = WALL_R - MARBLE_R;
  if (d > lim) {
    const nx = m.x / d;
    const ny = m.y / d;
    m.x = nx * lim;
    m.y = ny * lim;
    const vn = m.vx * nx + m.vy * ny;
    if (vn > 0) {
      m.vx -= (1 + 0.7) * vn * nx;
      m.vy -= (1 + 0.7) * vn * ny;
    }
  }
}

/** Run one shot to rest. Does not mutate the input world. */
export function simulateShot(input: World, shot: Shot, opts: { frames?: boolean } = {}): ShotResult {
  if (!validateShot(shot)) throw new Error("Invalid shot input");
  const w = cloneWorld(input);
  const [vx, vy] = shotVelocity(shot);
  w.shooter.vx = vx;
  w.shooter.vy = vy;
  const live = () => w.targets.filter((t) => !t.out);
  let knockedOut = 0;
  let touched = false;
  let steps = 0;
  const frames: NonNullable<ShotResult["frames"]> = [];
  const decay = Math.exp(-FRICTION * DT);

  for (; steps < MAX_STEPS; steps++) {
    const all = [w.shooter, ...live()];
    for (const m of all) {
      m.x += m.vx * DT;
      m.y += m.vy * DT;
      m.vx *= decay;
      m.vy *= decay;
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        if (collide(all[i], all[j]) && all[i] === w.shooter) touched = true;
      }
    }
    for (const m of all) wall(m);
    for (const t of live()) {
      if (Math.hypot(t.x, t.y) > w.ring + MARBLE_R * 0.2) {
        t.out = true;
        knockedOut += 1;
      }
    }
    if (opts.frames && steps % 4 === 0) {
      frames.push({
        shooter: [w.shooter.x, w.shooter.y],
        targets: w.targets.map((t) => [t.x, t.y, t.out] as [number, number, boolean]),
      });
    }
    let moving = false;
    for (const m of [w.shooter, ...live()]) {
      if (Math.hypot(m.vx, m.vy) > STOP_SPEED) {
        moving = true;
        break;
      }
    }
    if (!moving) break;
  }
  for (const m of [w.shooter, ...w.targets]) {
    m.vx = 0;
    m.vy = 0;
  }
  const precision = knockedOut > 0 && Math.hypot(w.shooter.x, w.shooter.y) <= PRECISION_RADIUS;
  const points = knockedOut * SCORE_OUT + (touched ? SCORE_HIT : 0) + (precision ? SCORE_PRECISION : 0);
  // shooter returns to the line for the next turn
  const [sx, sy] = shooterStart(w.ring);
  w.shooter.x = sx;
  w.shooter.y = sy;
  const result: ShotResult = { world: w, knockedOut, touched, precision, points, steps };
  if (opts.frames) {
    frames.push({ shooter: [w.shooter.x, w.shooter.y], targets: w.targets.map((t) => [t.x, t.y, t.out] as [number, number, boolean]) });
    result.frames = frames;
  }
  return result;
}

export function remaining(w: World): number {
  return w.targets.filter((t) => !t.out).length;
}

// ---------------------------------------------------------------- match

export type Mode = "solo" | "bot" | "local";
export const SHOTS_PER_PLAYER = 5;

export interface PlayerState {
  name: string;
  isBot: boolean;
  score: number;
  shots: Shot[];
}

export interface Match {
  rulesVersion: string;
  mode: Mode;
  difficulty: Difficulty;
  seed: number;
  rackIndex: number;
  world: World;
  players: PlayerState[];
  turn: number; // index into players
  shotsTaken: number; // total shots across players
  finished: boolean;
}

export function newMatch(mode: Mode, difficulty: Difficulty, seed: number, names: [string, string]): Match {
  const players: PlayerState[] =
    mode === "solo"
      ? [{ name: names[0], isBot: false, score: 0, shots: [] }]
      : [
          { name: names[0], isBot: false, score: 0, shots: [] },
          { name: names[1], isBot: mode === "bot", score: 0, shots: [] },
        ];
  return { rulesVersion: KANCHE_RULES_VERSION, mode, difficulty, seed, rackIndex: 0, world: newRack(seed, difficulty), players, turn: 0, shotsTaken: 0, finished: false };
}

/** Apply a simulated shot result to the match (pure). */
export function applyResult(m: Match, shot: Shot, r: ShotResult): Match {
  const players = m.players.map((p, i) => (i === m.turn ? { ...p, score: p.score + r.points, shots: [...p.shots, shot] } : p));
  const shotsTaken = m.shotsTaken + 1;
  const total = SHOTS_PER_PLAYER * players.length;
  let world = r.world;
  let rackIndex = m.rackIndex;
  if (remaining(world) === 0 && shotsTaken < total) {
    rackIndex += 1;
    world = newRack(m.seed + rackIndex * 7919, m.difficulty);
  }
  return { ...m, world, rackIndex, players, shotsTaken, turn: (m.turn + 1) % players.length, finished: shotsTaken >= total };
}

/** Replay a whole match from seed + shot lists. Used for deterministic-replay tests and future server validation. */
export function replayMatch(mode: Mode, difficulty: Difficulty, seed: number, shotsInOrder: Shot[]): Match {
  let m = newMatch(mode, difficulty, seed, ["P1", "P2"]);
  for (const s of shotsInOrder) {
    if (m.finished) throw new Error("Too many shots for this match");
    m = applyResult(m, s, simulateShot(m.world, s));
  }
  return m;
}

// ---------------------------------------------------------------- bot

const BOT_NOISE: Record<Difficulty, { angle: number; pickTop: number }> = {
  easy: { angle: 28, pickTop: 6 },
  medium: { angle: 10, pickTop: 3 },
  hard: { angle: 3, pickTop: 1 },
};

/** The bot evaluates candidate shots with the same physics engine, then adds difficulty-based error. Clearly labeled as a bot in the UI. */
export function chooseBotShot(world: World, difficulty: Difficulty, rnd: () => number): Shot {
  const cand: Array<{ shot: Shot; value: number }> = [];
  for (let a = 0; a < 1024; a += 32) {
    for (const power of [35, 55, 75, 95]) {
      const shot = { angle: a, power };
      const r = simulateShot(world, shot);
      cand.push({ shot, value: r.points + rnd() * 0.5 });
    }
  }
  cand.sort((x, y) => y.value - x.value);
  const { angle, pickTop } = BOT_NOISE[difficulty];
  const pick = cand[Math.floor(rnd() * Math.min(pickTop, cand.length))].shot;
  const jitter = Math.round((rnd() - 0.5) * 2 * angle);
  return { angle: (((pick.angle + jitter) % 1024) + 1024) % 1024, power: pick.power };
}
