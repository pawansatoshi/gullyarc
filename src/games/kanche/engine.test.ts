import { describe, expect, it } from "vitest";
import {
  KANCHE_RULES_VERSION, SCORE_OUT, SHOTS_PER_PLAYER, applyResult, chooseBotShot, mulberry32, newMatch, newRack,
  remaining, replayMatch, shotFromDrag, simulateShot, validateShot, type Shot,
} from "./engine";

// shooter starts at the bottom (0, -(ring+0.16)); angle 256/1024 turns = +y (straight up toward the pack)
const UP: Shot = { angle: 256, power: 90 };

describe("kanche engine", () => {
  it("is deterministic for the same seed and shot", () => {
    const a = simulateShot(newRack(42, "medium"), UP);
    const b = simulateShot(newRack(42, "medium"), UP);
    expect(a.points).toBe(b.points);
    expect(a.world.targets.map((t) => [t.x, t.y, t.out])).toEqual(b.world.targets.map((t) => [t.x, t.y, t.out]));
  });

  it("a hard straight shot into the rack touches marbles and can knock them out", () => {
    const r = simulateShot(newRack(7, "easy"), UP);
    expect(r.touched).toBe(true);
    expect(r.knockedOut).toBeGreaterThan(0);
    expect(r.points).toBeGreaterThanOrEqual(r.knockedOut * SCORE_OUT);
  });

  it("a shot away from the rack scores nothing", () => {
    const r = simulateShot(newRack(7, "medium"), { angle: 768, power: 60 }); // downward, away
    expect(r.knockedOut).toBe(0);
    expect(r.touched).toBe(false);
    expect(r.points).toBe(0);
  });

  it("does not mutate the input world", () => {
    const w = newRack(3, "medium");
    const before = JSON.stringify(w);
    simulateShot(w, UP);
    expect(JSON.stringify(w)).toBe(before);
  });

  it("rejects invalid inputs", () => {
    expect(validateShot({ angle: -1, power: 10 })).toBe(false);
    expect(validateShot({ angle: 1024, power: 10 })).toBe(false);
    expect(validateShot({ angle: 10, power: 0 })).toBe(false);
    expect(validateShot({ angle: 10, power: 101 })).toBe(false);
    expect(validateShot({ angle: 1.5, power: 10 })).toBe(false);
    expect(() => simulateShot(newRack(1, "easy"), { angle: 5, power: 1000 })).toThrow();
  });

  it("converts a drag into the opposite-direction quantized shot", () => {
    // pulling down (dy>0) fires up (+y in world = angle 256)
    const s = shotFromDrag(0, 50, 100);
    expect(s).not.toBeNull();
    expect(Math.abs((s as Shot).angle - 768)).toBeLessThan(2); // atan2(-dy,-dx): up in screen coords is -y world
    expect(shotFromDrag(0, 0.1, 100)).toBeNull();
  });

  it("replays a full match deterministically from seed + shots", () => {
    const rnd = mulberry32(5);
    let m = newMatch("bot", "medium", 99, ["Me", "Bot"]);
    const shots: Shot[] = [];
    while (!m.finished) {
      const s: Shot = { angle: Math.floor(rnd() * 1024), power: 20 + Math.floor(rnd() * 80) };
      shots.push(s);
      m = applyResult(m, s, simulateShot(m.world, s));
    }
    const replay = replayMatch("bot", "medium", 99, shots);
    expect(replay.players.map((p) => p.score)).toEqual(m.players.map((p) => p.score));
    expect(replay.rulesVersion).toBe(KANCHE_RULES_VERSION);
    expect(shots.length).toBe(SHOTS_PER_PLAYER * 2);
  });

  it("rejects replays with too many shots", () => {
    const shots = Array.from({ length: SHOTS_PER_PLAYER + 1 }, () => UP);
    expect(() => replayMatch("solo", "easy", 1, shots)).toThrow();
  });

  it("solo ends after exactly five shots", () => {
    let m = newMatch("solo", "easy", 11, ["Me", ""]);
    for (let i = 0; i < SHOTS_PER_PLAYER; i++) m = applyResult(m, UP, simulateShot(m.world, UP));
    expect(m.finished).toBe(true);
    expect(m.players).toHaveLength(1);
  });

  it("racks a new set of marbles when the rack is cleared mid-match", () => {
    const m = newMatch("solo", "easy", 5, ["Me", ""]);
    const cleared = { ...m.world, targets: m.world.targets.map((t) => ({ ...t, out: true })) };
    const next = applyResult({ ...m, world: cleared }, UP, { world: cleared, knockedOut: 0, touched: false, precision: false, points: 0, steps: 0 });
    expect(remaining(next.world)).toBe(7);
    expect(next.rackIndex).toBe(1);
  });

  it("bot picks a valid shot using the same engine", () => {
    const s = chooseBotShot(newRack(8, "medium"), "hard", mulberry32(1));
    expect(validateShot(s)).toBe(true);
  });
});
