/**
 * Device-local personal bests for guest play. These are UNRANKED: they never feed leaderboards,
 * never touch a chain, and never unlock rewards. Only server-validated results can do that.
 */
export interface Best {
  game: string;
  mode: string;
  difficulty: string;
  score: number;
  at: number;
}
const KEY = "gullyarc:bests";

export function loadBests(): Best[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Best[];
  } catch {
    return [];
  }
}

export function recordBest(game: string, mode: string, difficulty: string, score: number): void {
  const all = loadBests();
  const i = all.findIndex((b) => b.game === game && b.mode === mode && b.difficulty === difficulty);
  if (i >= 0) {
    if (score > all[i].score) all[i] = { ...all[i], score, at: Date.now() };
  } else all.push({ game, mode, difficulty, score, at: Date.now() });
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}
