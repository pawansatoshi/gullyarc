export type GameStatus = "playable" | "in-development";

export interface GameInfo {
  id: string;
  name: string;
  hindi: string;
  blurb: string;
  status: GameStatus;
  /** Modes that are actually implemented and tested today. Empty until the game ships. */
  modes: string[];
  /** Specific note shown when the game is not live. */
  note?: string;
}

/** A game is "playable" only when its core mechanics are implemented and tested. */
export const GAMES: GameInfo[] = [
  {
    id: "kanche",
    name: "Kanche",
    hindi: "कंचे",
    blurb: "Flick your shooter marble into the rack and knock marbles out of the ring.",
    status: "playable",
    modes: ["Five-shot challenge (guest, unranked)", "Vs computer (bot)", "Local two-player (one device)", "Easy / Medium / Hard"],
  },
  { id: "gilli-danda", name: "Gilli Danda", hindi: "गिल्ली डंडा", blurb: "Launch the gilli, time your strike, score distance and accuracy.", status: "in-development", modes: [], note: "Phase 6. Not playable yet." },
  { id: "pitthu", name: "Pitthu / Lagori", hindi: "पिट्ठू", blurb: "Throw at seven stacked stones, then rebuild the stack before you are tagged.", status: "in-development", modes: [], note: "Phase 6. Not playable yet." },
  { id: "lattu", name: "Lattu", hindi: "लट्टू", blurb: "Pull the string, launch the top, and keep it spinning.", status: "in-development", modes: [], note: "Phase 6. Not playable yet." },
  { id: "stapu", name: "Stapu / Hopscotch", hindi: "स्टापू", blurb: "Throw the marker and hop the numbered court without a foul.", status: "in-development", modes: [], note: "Phase 6. Not playable yet." },
  { id: "kabaddi", name: "Kabaddi", hindi: "कबड्डी", blurb: "A simplified 2D raid: tag defenders and get back before time runs out.", status: "in-development", modes: [], note: "Phase 6. Not playable yet." },
];

export const KANCHE_RULES = {
  background:
    "Kanche (also called kancha, goli or gutti) is played on dusty lanes across India. The usual game is to flick a shooter marble from outside a drawn circle and knock the marbles inside it out. Rules differ by region.",
  digital: [
    "A rack of seven glass marbles sits in the middle of a dirt arena. A dashed ring marks the ring-out line.",
    "Touch and pull back anywhere on the arena, then release. The shooter flies the opposite way. A longer pull is a stronger shot. (Keyboard: arrows aim, plus/minus change power, Enter shoots.)",
    "Every marble that leaves the ring scores 10. Hitting any marble scores 2. If at least one marble leaves and your shooter stops inside the small inner circle, you earn a 5-point precision bonus.",
    "Each player takes 5 shots. If the rack is cleared, a fresh rack appears. Highest score wins.",
    "Vs computer: the bot picks shots with the same physics engine, with difficulty-based error. It is always labeled as a bot.",
    "Local two-player: players take turns on the same device.",
  ],
  tips: ["Aim at the edge of a marble to send it sideways out of the ring.", "A medium-strong shot that stops near the centre earns the precision bonus.", "On Hard the ring is wider, so marbles must travel farther."],
  mistakes: ["Pulling too short: the shot barely moves.", "Always shooting at full power: the shooter flies out of the central zone."],
  reward: "Guest and offline scores are unranked and carry no reward eligibility. Only server-validated results can ever enter rankings or tournaments.",
};
