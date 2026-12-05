/**
 * Computer opponents for the shared "same seed, compare scores" challenge format.
 * Every bot attempt is built from legal inputs and scored by the SAME ranked replay engine,
 * so a bot can never score something a human could not. Bots are always labeled in the UI.
 */
import { mulberry32, type Difficulty, type GameId } from "./core";
import { RANKED } from "./registry";
import * as gilli from "./gilliDanda/engine";
import * as pitthu from "./pitthu/engine";
import * as lattu from "./lattu/engine";
import * as stapu from "./stapu/engine";
import * as kab from "./kabaddi/engine";
import { chooseBotShot, newMatch, simulateShot, applyResult, SHOTS_PER_PLAYER, type Shot } from "./kanche/engine";

export function botInputs(game: GameId, difficulty: Difficulty, seed: number): unknown[] {
  const rnd = mulberry32((seed ^ 0xb07) >>> 0);
  switch (game) {
    case "kanche": {
      let m = newMatch("solo", difficulty, seed, ["", ""]);
      const shots: Shot[] = [];
      while (!m.finished) {
        const s = chooseBotShot(m.world, difficulty, rnd);
        shots.push(s);
        m = applyResult(m, s, simulateShot(m.world, s));
      }
      return shots.slice(0, SHOTS_PER_PLAYER);
    }
    case "gilli-danda":
      return Array.from({ length: gilli.GILLI_ROUNDS }, () => gilli.botStrike(difficulty, rnd));
    case "pitthu": {
      const out: pitthu.PitthuInput[] = [];
      for (let r = 0; r < pitthu.ROUNDS; r++) {
        let knocked = 0;
        for (let t = 0; t < pitthu.THROWS_PER_ROUND && knocked === 0; t++) {
          const th = pitthu.botThrow(difficulty, rnd);
          out.push({ k: "throw", ...th });
          knocked = pitthu.simulateThrow(seed, r, t, difficulty, th.aim, th.power).knocked;
        }
        if (knocked > 0) {
          const ms = Math.max(knocked * pitthu.MIN_MS_PER_STONE, pitthu.botRebuildMs(difficulty, knocked, rnd));
          out.push({ k: "rebuild", ms });
        }
      }
      return out;
    }
    case "lattu":
      return Array.from({ length: lattu.ATTEMPTS }, (_, a) => lattu.botAttempt(seed, a, difficulty));
    case "stapu": {
      const out: stapu.StapuInput[] = [];
      let lives = stapu.LIVES;
      let level = 1;
      let tries = 0;
      while (level <= stapu.LEVELS && lives > 0 && out.length < 70) {
        const th = stapu.botThrow(difficulty, level, rnd);
        out.push({ k: "throw", ...th });
        tries++;
        const o = stapu.resolveThrow(seed, level, tries, difficulty, th.aim, th.power);
        if (o.box !== level || o.onLine) {
          lives--;
          continue;
        }
        const devs = stapu.botHops(difficulty, rnd);
        out.push({ k: "hop", devs });
        if (Math.max(...devs.map(Math.abs)) > stapu.HOP_TOLERANCE[difficulty]) lives--;
        else {
          level++;
          tries = 0;
        }
      }
      return out;
    }
    case "kabaddi":
      return Array.from({ length: kab.RAIDS }, (_, r) => kab.botRaidInputs(difficulty, seed, r));
  }
}

export function botScore(game: GameId, difficulty: Difficulty, seed: number): number {
  const r = RANKED[game].replay(difficulty, seed, botInputs(game, difficulty, seed));
  return r.valid ? r.score : 0;
}
