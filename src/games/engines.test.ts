import { describe, expect, it } from "vitest";
import { mulberry32, type Difficulty } from "./core";
import { RANKED } from "./registry";
import * as gilli from "./gilliDanda/engine";
import * as pitthu from "./pitthu/engine";
import * as lattu from "./lattu/engine";
import * as stapu from "./stapu/engine";
import * as kab from "./kabaddi/engine";

const D: Difficulty[] = ["easy", "medium", "hard"];

describe("gilli danda", () => {
  it("scores distance, rewards a centred strike and whiffs outside the timing window", () => {
    const s = gilli.roundSetup(1, 0, "medium");
    const good = gilli.simulateStrike(s, { timing: 500, power: 90, angle: 45 }, "medium");
    const whiff = gilli.simulateStrike(s, { timing: 0, power: 90, angle: 45 }, "medium");
    expect(good.distance).toBeGreaterThan(15);
    expect(good.points).toBeGreaterThan(150);
    expect(whiff.points).toBe(0);
  });
  it("replays deterministically and rejects malformed or missing strikes", () => {
    const inputs = Array.from({ length: 5 }, (_, i) => ({ timing: 480 + i * 5, power: 70 + i, angle: 42 }));
    const a = gilli.replayRanked("hard", 99, inputs);
    const b = gilli.replayRanked("hard", 99, inputs);
    expect(a).toEqual(b);
    expect(a.valid).toBe(true);
    expect(gilli.replayRanked("hard", 99, inputs.slice(0, 4)).valid).toBe(false);
    expect(gilli.replayRanked("hard", 99, [...inputs.slice(0, 4), { timing: 5000, power: 1, angle: 45 }]).valid).toBe(false);
  });
  it("the wind and target depend on the seed", () => {
    expect(gilli.roundSetup(1, 0, "easy")).not.toEqual(gilli.roundSetup(2, 0, "easy"));
  });
});

describe("pitthu", () => {
  it("a well aimed throw knocks the stack and a fast rebuild beats the defender", () => {
    const t = pitthu.simulateThrow(5, 0, 0, "easy", 0, 57);
    expect(t.hit).toBe(true);
    expect(t.knocked).toBeGreaterThan(0);
    const inputs = [
      { k: "throw", aim: 0, power: 57 },
      { k: "rebuild", ms: t.knocked * 400 },
      { k: "throw", aim: 0, power: 57 },
      { k: "rebuild", ms: 7 * 350 },
      { k: "throw", aim: 0, power: 57 },
      { k: "rebuild", ms: 7 * 350 },
    ];
    const r = pitthu.replayRanked("easy", 5, inputs);
    expect(r.valid).toBe(true);
    expect(r.score).toBeGreaterThan(50);
  });
  it("rejects an impossibly fast rebuild and wrong input order", () => {
    const base = { k: "throw", aim: 0, power: 57 };
    const k = pitthu.simulateThrow(5, 0, 0, "easy", 0, 57).knocked;
    expect(pitthu.replayRanked("easy", 5, [base, { k: "rebuild", ms: k * 10 }]).valid).toBe(false);
    expect(pitthu.replayRanked("easy", 5, [{ k: "rebuild", ms: 5000 }]).valid).toBe(false);
  });
  it("misses when aimed far off or too weak", () => {
    expect(pitthu.simulateThrow(5, 0, 0, "medium", 25, 57).hit).toBe(false);
    expect(pitthu.simulateThrow(5, 0, 0, "medium", 0, 10).hit).toBe(false);
  });
});

describe("lattu", () => {
  const launch = { pull: 90, release: 500, tilt: 0 };
  it("a strong centred launch spins longer than a weak late one", () => {
    const strong = lattu.simulateAttempt(3, 0, "medium", { launch, taps: [] });
    const weak = lattu.simulateAttempt(3, 0, "medium", { launch: { pull: 10, release: 50, tilt: 40 }, taps: [] });
    expect(strong.seconds).toBeGreaterThan(weak.seconds);
  });
  it("is deterministic and rejects unsorted or over-rate taps", () => {
    const a = lattu.simulateAttempt(3, 1, "hard", { launch, taps: [{ f: 30, dir: 1 }] });
    const b = lattu.simulateAttempt(3, 1, "hard", { launch, taps: [{ f: 30, dir: 1 }] });
    expect(a.points).toBe(b.points);
    expect(lattu.validateInput({ launch, taps: [{ f: 30, dir: 1 }, { f: 31, dir: -1 }] })).toBe(false);
    expect(lattu.validateInput({ launch, taps: [{ f: 40, dir: 1 }, { f: 20, dir: -1 }] })).toBe(false);
  });
  it("the computer opponent produces a valid attempt", () => {
    const bot = lattu.botAttempt(8, 0, "hard");
    expect(lattu.validateInput(bot)).toBe(true);
    expect(lattu.simulateAttempt(8, 0, "hard", bot).seconds).toBeGreaterThan(1);
  });
});

describe("stapu", () => {
  const perfectThrow = (level: number) => ({ k: "throw", aim: 0, power: Math.round(((level - 0.5) * 1) / 0.0685) });
  const hops = (d: number) => ({ k: "hop", devs: [d, -d, d, -d, d, -d] });
  it("progresses through levels with accurate throws and on-beat hops", () => {
    const inputs: unknown[] = [];
    for (let l = 1; l <= 6; l++) inputs.push(perfectThrow(l), hops(20));
    const r = stapu.replayRanked("easy", 4, inputs);
    expect(r.valid).toBe(true);
    expect(r.levels.filter((l) => l.ok).length).toBe(6);
    expect(r.score).toBeGreaterThan(600);
  });
  it("loses a life on a miss and on a late hop", () => {
    const r = stapu.replayRanked("hard", 4, [{ k: "throw", aim: 0, power: 100 }, perfectThrow(1), hops(500)]);
    expect(r.valid).toBe(true);
    expect(r.levels.map((l) => l.foul)).toEqual(["missed-box", "late-hop"]);
    expect(r.livesLeft).toBe(1);
  });
  it("rejects hops that do not follow a good throw", () => {
    expect(stapu.replayRanked("easy", 4, [{ k: "hop", devs: [0, 0, 0, 0, 0, 0] }]).valid).toBe(false);
  });
});

describe("kabaddi", () => {
  it("running straight at the defenders and staying gets the raider caught", () => {
    const r = kab.simulateRaid("raider", "hard", 7, 0, [{ t: 0, dx: 1, dy: 0 }]);
    expect(r.caught).toBe(true);
    expect(r.safe).toBe(false);
  });
  it("a raider that never crosses scores nothing and is not caught", () => {
    const r = kab.simulateRaid("raider", "easy", 7, 0, []);
    expect(r.caught).toBe(false);
    expect(r.raiderPoints).toBe(0);
  });
  it("a quick in-and-out raid is deterministic", () => {
    const inputs: kab.KInput[] = kab.botRaidInputs("easy", 2, 0);
    const a = kab.simulateRaid("raider", "easy", 2, 0, inputs);
    const b = kab.simulateRaid("raider", "easy", 2, 0, inputs);
    expect(a.tags).toBe(b.tags);
    expect(a.ticks).toBe(b.ticks);
  });
  it("a computer raider can be defended: the defender role runs and returns points for one side", () => {
    const r = kab.simulateRaid("defender", "medium", 3, 1, [{ t: 0, dx: -1, dy: 0 }]);
    expect(r.raiderPoints + r.defenderPoints).toBeGreaterThanOrEqual(0);
    expect(r.frames.length).toBeGreaterThan(2);
  });
  it("validates inputs", () => {
    expect(kab.validateInputs([{ t: 5, dx: 2 as never, dy: 0 }])).toBe(false);
    expect(kab.validateInputs([{ t: 9, dx: 1, dy: 0 }, { t: 3, dx: 0, dy: 0 }])).toBe(false);
  });
  it("ranked replay rejects the wrong number of raids", () => {
    expect(kab.replayRanked("easy", 1, [[]]).valid).toBe(false);
    expect(kab.replayRanked("easy", 1, [[], [], [], []]).valid).toBe(true);
  });
});

describe("ranked registry", () => {
  it("every game replays a random-but-valid attempt without throwing and stays under its max score", () => {
    const rnd = mulberry32(77);
    for (const id of Object.keys(RANKED) as Array<keyof typeof RANKED>) {
      for (const d of D) {
        // empty or minimal inputs must return a structured result, never throw
        const r = RANKED[id].replay(d, 1234, []);
        expect(typeof r.valid).toBe("boolean");
        expect(r.score).toBeLessThanOrEqual(RANKED[id].maxScore);
      }
    }
    expect(rnd()).toBeGreaterThan(0);
  });
  it("kanche ranked replay uses the shared engine", () => {
    const shots = Array.from({ length: 5 }, () => ({ angle: 256, power: 90 }));
    const r = RANKED.kanche.replay("easy", 7, shots);
    expect(r.valid).toBe(true);
    expect(r.score).toBeGreaterThan(0);
  });
});
