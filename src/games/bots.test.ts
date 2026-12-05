import { describe, expect, it } from "vitest";
import { botInputs, botScore } from "./bots";
import { RANKED, GAME_IDS } from "./registry";
import type { Difficulty } from "./core";

const D: Difficulty[] = ["easy", "medium", "hard"];

describe("computer opponents", () => {
  for (const id of GAME_IDS) {
    it(`${id}: bot inputs are legal for every difficulty and scored by the ranked engine`, () => {
      for (const d of D) {
        const inputs = botInputs(id, d, 4242);
        const r = RANKED[id].replay(d, 4242, inputs);
        expect(r.valid, `${id}/${d}: ${r.reason}`).toBe(true);
        expect(r.score).toBeGreaterThanOrEqual(0);
        expect(r.score).toBeLessThanOrEqual(RANKED[id].maxScore);
      }
    });
    it(`${id}: bot is deterministic for a seed`, () => {
      expect(botScore(id, "medium", 9)).toBe(botScore(id, "medium", 9));
    });
  }
});
