import type { Difficulty, GameId, ReplayResult } from "./core";
import { KANCHE_RULES_VERSION, SHOTS_PER_PLAYER, replayMatch, validateShot, type Shot } from "./kanche/engine";
import { GILLI_RULES_VERSION, replayRanked as gilli } from "./gilliDanda/engine";
import { PITTHU_RULES_VERSION, replayRanked as pitthu } from "./pitthu/engine";
import { LATTU_RULES_VERSION, replayRanked as lattu } from "./lattu/engine";
import { STAPU_RULES_VERSION, replayRanked as stapu } from "./stapu/engine";
import { KABADDI_RULES_VERSION, replayRanked as kabaddi } from "./kabaddi/engine";

function kanche(difficulty: Difficulty, seed: number, inputs: unknown[]): ReplayResult {
  const bad = (reason: string): ReplayResult => ({ valid: false, reason, score: 0, accuracy: 0, rulesVersion: KANCHE_RULES_VERSION });
  if (!Array.isArray(inputs) || inputs.length !== SHOTS_PER_PLAYER) return bad("wrong number of shots");
  if (!inputs.every((s) => validateShot(s as Shot))) return bad("invalid shot");
  const m = replayMatch("solo", difficulty, seed, inputs as Shot[]);
  const hits = m.players[0].score > 0 ? 1 : 0;
  return { valid: true, score: m.players[0].score, accuracy: hits ? 100 : 0, rulesVersion: KANCHE_RULES_VERSION };
}

export interface RankedEngine {
  rulesVersion: string;
  /** Deterministically re-simulates a ranked solo attempt. Used by the server; never trust a client score. */
  replay: (difficulty: Difficulty, seed: number, inputs: unknown[]) => ReplayResult;
  /** Upper bound on a believable score, used to reject impossible submissions before replaying. */
  maxScore: number;
  /** Fastest believable wall-clock duration of a full attempt in seconds. */
  minDurationSec: number;
}

export const RANKED: Record<GameId, RankedEngine> = {
  kanche: { rulesVersion: KANCHE_RULES_VERSION, replay: kanche, maxScore: 5 * (7 * 10 + 2 + 5) + 400, minDurationSec: 8 },
  "gilli-danda": { rulesVersion: GILLI_RULES_VERSION, replay: gilli, maxScore: 5 * 600, minDurationSec: 10 },
  pitthu: { rulesVersion: PITTHU_RULES_VERSION, replay: pitthu, maxScore: 3 * 140, minDurationSec: 12 },
  lattu: { rulesVersion: LATTU_RULES_VERSION, replay: lattu, maxScore: 3 * 430, minDurationSec: 10 },
  stapu: { rulesVersion: STAPU_RULES_VERSION, replay: stapu, maxScore: 6 * 130 + 150, minDurationSec: 20 },
  kabaddi: { rulesVersion: KABADDI_RULES_VERSION, replay: kabaddi, maxScore: 4 * (500 + 50 + 60), minDurationSec: 20 },
};

export const GAME_IDS = Object.keys(RANKED) as GameId[];
export function isGameId(v: unknown): v is GameId {
  return typeof v === "string" && v in RANKED;
}
