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
    id: "kanche", name: "Kanche", hindi: "कंचे", blurb: "Flick your shooter marble into the rack and knock marbles out of the ring.", status: "playable",
    modes: ["Five-shot challenge", "Ranked challenge (server-verified)", "Vs computer bot (turns)", "Local two-player (turns)", "Easy / Medium / Hard"],
  },
  {
    id: "gilli-danda", name: "Gilli Danda", hindi: "गिल्ली डंडा", blurb: "Time your strike, launch the gilli past the wind and land it in the star zone.", status: "playable",
    modes: ["Solo", "Ranked challenge (server-verified)", "Vs computer bot (same seed)", "Local two-player (same seed)", "Practice", "Easy / Medium / Hard"],
  },
  {
    id: "pitthu", name: "Pitthu / Lagori", hindi: "पिट्ठू", blurb: "Knock down seven stones, then rebuild the stack before the defender's ball tags you.", status: "playable",
    modes: ["Solo", "Ranked challenge (server-verified)", "Vs computer bot (same seed)", "Local two-player (same seed)", "Practice", "Easy / Medium / Hard"],
  },
  {
    id: "lattu", name: "Lattu", hindi: "लट्टू", blurb: "Pull the string, release on time and keep your spinning top balanced as long as you can.", status: "playable",
    modes: ["Solo", "Ranked challenge (server-verified)", "Vs computer bot (same seed)", "Local two-player (same seed)", "Practice", "Easy / Medium / Hard"],
  },
  {
    id: "stapu", name: "Stapu / Hopscotch", hindi: "स्टापू", blurb: "Throw the marker into the numbered box, then hop the court on the beat. Six levels, three lives.", status: "playable",
    modes: ["Solo", "Ranked challenge (server-verified)", "Vs computer bot (same seed)", "Local two-player (same seed)", "Practice", "Easy / Medium / Hard"],
  },
  {
    id: "kabaddi", name: "Kabaddi", hindi: "कबड्डी", blurb: "Raid the other half, tag defenders and get back. In Practice you can defend against a computer raider too.", status: "playable",
    modes: ["Solo raids", "Ranked challenge (server-verified)", "Vs computer bot (same seed)", "Local two-player (same seed)", "Practice: raid or defend", "Easy / Medium / Hard"],
  },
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
