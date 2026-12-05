import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Expand, Pause, Play as PlayIcon, RotateCcw, Shrink, Volume2 } from "lucide-react";
import type { Difficulty, GameId } from "../core";
import { RANKED } from "../registry";
import { botScore } from "../bots";
import { recordBest } from "../scores";
import { GAMES } from "../catalog";
import { useI18n } from "@/i18n";
import { usePrefs } from "@/prefs/PrefsProvider";
import { playSfx, speak } from "@/audio/audio";
import { RankedSubmit } from "@/online/RankedSubmit";
import { useOnline } from "@/online/OnlineProvider";
import { useNetwork } from "@/network/NetworkProvider";
import { apiCall, type Challenge } from "@/online/api";

export interface PlayProps {
  seed: number;
  difficulty: Difficulty;
  paused: boolean;
  /** Player label shown in the HUD (for example "Player 2"). */
  who: string;
  mode: string;
  onFinish: (r: { inputs: unknown[] }) => void;
  say: (text: string) => void;
  sfx: (k: "click" | "release" | "hit" | "out" | "win" | "lose") => void;
}

type Mode = "solo" | "ranked" | "bot" | "local" | "practice";

function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

interface Outcome {
  inputs: unknown[];
  score: number;
  accuracy: number;
  valid: boolean;
}

export function GameFrame({ game, Play, tournament }: { game: GameId; Play: ComponentType<PlayProps>; tournament?: { id: string; difficulty: Difficulty } }) {
  const info = GAMES.find((g) => g.id === game);
  const { t, info: lang } = useI18n();
  const { prefs } = usePrefs();
  const [mode, setMode] = useState<Mode>(tournament ? "ranked" : "bot");
  const [difficulty, setDifficulty] = useState<Difficulty>(tournament?.difficulty ?? "medium");
  const [seed, setSeed] = useState(() => randomSeed());
  const [phase, setPhase] = useState<"setup" | "play" | "result">("setup");
  const [turn, setTurn] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [paused, setPaused] = useState(false);
  const [caption, setCaption] = useState("");
  const [fs, setFs] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [runKey, setRunKey] = useState(0);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [startError, setStartError] = useState<string>();
  const hindi = lang.speech.toLowerCase().startsWith("hi");
  const expertLabel = hindi ? "एक्सपर्ट कंप्यूटर" : "Expert computer";
  const computerLabel = difficulty === "hard" ? expertLabel : (hindi ? "कंप्यूटर खिलाड़ी" : "Computer opponent");
  const online = useOnline();
  const { network } = useNetwork();

  const say = useCallback(
    (text: string) => {
      setCaption(text);
      if (prefs.voice) speak(text, lang.speech, prefs.speechRate, prefs.volume);
    },
    [prefs.voice, prefs.speechRate, prefs.volume, lang.speech],
  );
  const sfx = useCallback((k: Parameters<PlayProps["sfx"]>[0]) => playSfx(k, prefs.sfx ? prefs.volume : 0), [prefs.sfx, prefs.volume]);

  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const players = mode === "local" ? 2 : 1;
  const labelOf = (i: number) => (mode === "local" ? (i === 0 ? t("kanche.playerOne") : t("kanche.playerTwo")) : t("kanche.playerOne"));

  const start = async (m: Mode = mode, selectedDifficulty: Difficulty = difficulty) => {
    // Never convert a ranked/tournament attempt into a computer match.
    if (tournament && m !== "ranked") return;
    setStartError(undefined);
    let nextSeed = randomSeed();
    setChallenge(null);
    if (m === "ranked") {
      if (!network || online.rankedBlocker || !online.sessionAddress) {
        setStartError(online.rankedBlocker ?? t("online.signInFirst"));
        return;
      }
      const r = await apiCall<Challenge>("challenge", { method: "POST", chainId: network.chainId, body: { game, difficulty: selectedDifficulty, ...(tournament ? { tournamentId: tournament.id } : {}) } });
      if (!r.ok) {
        setStartError(r.error);
        return;
      }
      setChallenge(r.data);
      nextSeed = r.data.seed;
    }
    setMode(m);
    setDifficulty(selectedDifficulty);
    setSeed(nextSeed);
    setOutcomes([]);
    setTurn(0);
    setPaused(false);
    setRunKey((k) => k + 1);
    setPhase("play");
    say(t("games.startHint"));
  };

  const finish = (r: { inputs: unknown[] }) => {
    const res = RANKED[game].replay(difficulty, seed, r.inputs);
    const out: Outcome = { inputs: r.inputs, score: res.score, accuracy: res.accuracy, valid: res.valid };
    const next = [...outcomes, out];
    setOutcomes(next);
    if (mode === "local" && next.length < players) {
      setTurn(next.length);
      setRunKey((k) => k + 1);
      return;
    }
    if (mode !== "practice" && mode !== "ranked") recordBest(game, mode, difficulty, next[0].score);
    const opponent = mode === "bot" ? botScore(game, difficulty, seed) : undefined;
    const positive = out.valid && (opponent === undefined ? next[0].score > 0 : next[0].score >= opponent);
    sfx(positive ? "win" : "lose");
    setPhase("result");
  };

  const bot = useMemo(() => (phase === "result" && mode === "bot" ? botScore(game, difficulty, seed) : 0), [phase, mode, game, difficulty, seed]);

  const toggleFs = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await wrapRef.current?.requestFullscreen();
        const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        await o.lock?.("landscape").catch(() => undefined);
      }
    } catch {
      /* fullscreen unsupported: the game still works inline */
    }
  };

  const winner = (() => {
    if (phase !== "result") return "";
    const a = outcomes[0]?.score ?? 0;
    if (mode === "bot") return a > bot ? t("kanche.playerOne") + " " + t("kanche.wins") : a < bot ? t("kanche.bot") + " " + t("kanche.wins") : t("kanche.tie");
    if (mode === "local") {
      const b = outcomes[1]?.score ?? 0;
      return a > b ? t("kanche.playerOne") + " " + t("kanche.wins") : a < b ? t("kanche.playerTwo") + " " + t("kanche.wins") : t("kanche.tie");
    }
    return "";
  })();

  return (
    <div ref={wrapRef} className={fs ? "overflow-auto p-3" : "space-y-3"} style={fs ? { background: "var(--bg)", minHeight: "100dvh" } : undefined}>
      {phase === "setup" && (
        <div className="card-pad space-y-3">
          {tournament && <p className="notice text-sm">{t("tour.playing")}</p>}
          <div className={tournament ? "hidden" : "grid grid-cols-2 gap-2 sm:grid-cols-5"} role="group" aria-label="Mode">
            {(
              [
                ["solo", t("games.mode.solo")],
                ["ranked", t("games.mode.ranked")],
                ["bot", t("games.mode.bot")],
                ["local", t("games.mode.local")],
                ["practice", t("games.practice")],
              ] as Array<[Mode, string]>
            ).map(([m, label]) => (
              <button key={m} className={mode === m ? "btn-primary" : "btn-soft"} aria-pressed={mode === m} onClick={() => setMode(m)}>
                <span className="text-xs leading-tight">{label}</span>
              </button>
            ))}
          </div>
          <div className={tournament ? "hidden" : "flex flex-wrap items-center gap-2"} role="group" aria-label={t("kanche.difficulty")}>
            <span className="label">{t("kanche.difficulty")}</span>
            {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
              <button key={d} className={difficulty === d ? "btn-primary !min-h-[40px]" : "btn-soft !min-h-[40px]"} aria-pressed={difficulty === d} onClick={() => setDifficulty(d)}>
                {t(`kanche.${d}` as const)}
              </button>
            ))}
          </div>
          {mode === "ranked" && (
            <div className="notice space-y-2 text-sm">
              {online.rankedBlocker ? <p>{online.rankedBlocker}</p> : online.sessionAddress ? <p>{t("online.signedInAs")} {online.sessionAddress.slice(0, 6)}…{online.sessionAddress.slice(-4)}. {t("online.rankedNote")}</p> : (
                <>
                  <p>{t("online.rankedNeedsSignIn")}</p>
                  <button className="btn-soft" disabled={online.busy} onClick={() => void online.signIn()}>{t("online.signIn")}</button>
                  {online.error && <p style={{ color: "var(--danger)" }}>{online.error}</p>}
                </>
              )}
            </div>
          )}
          {startError && <p className="notice-bad" role="alert">{startError}</p>}
          {!tournament && <div className="notice space-y-2">
            <p className="font-semibold text-sm">{hindi ? "खिलाड़ी का इंतजार नहीं — कंप्यूटर से खेलें" : "No waiting — challenge the computer"}</p>
            <p className="text-xs">{hindi ? "कंप्यूटर असली खिलाड़ी नहीं है। दोनों एक जैसे नियमों और चुनौती पर खेलते हैं; स्कोर की तुलना होती है। कोई वॉलेट या ऑनलाइन खिलाड़ी जरूरी नहीं।" : "An explicitly labeled computer opponent plays the same seeded challenge under the same rules. Compare scores without a wallet or online player. This is not live PvP."}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn-soft" onClick={() => void start("bot", "medium")}>{hindi ? "कंप्यूटर से खेलें" : "Quick vs computer"}</button>
              <button type="button" className="btn-primary" onClick={() => void start("bot", "hard")}>{expertLabel}</button>
            </div>
            <p className="text-xs muted">{hindi ? "एक्सपर्ट = कठिन स्तर। ये मैच अनरैंक्ड हैं; USDC इनाम नहीं।" : "Expert uses Hard difficulty. Computer matches are unranked and carry no USDC rewards."}</p>
          </div>}
          {mode === "bot" && <p className="text-xs muted">{t("games.botNote")}</p>}
          {mode === "local" && <p className="text-xs muted">{t("games.localNote")}</p>}
          {mode === "practice" && <p className="text-xs muted">{t("games.practiceNote")}</p>}
          <button className="btn-primary w-full" disabled={mode === "ranked" && (!!online.rankedBlocker || !online.sessionAddress)} onClick={() => void start()}>
            <PlayIcon size={16} /> {t("games.playNow")}
          </button>
          <p className="text-xs muted">{t("games.unranked")}</p>
        </div>
      )}

      {phase === "play" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip">{info?.name} · {t(`kanche.${difficulty}` as const)}</span>
            <span className="chip">{labelOf(turn)}</span>
            {mode === "bot" && <span className="chip">{computerLabel} · BOT</span>}
            {mode === "practice" && <span className="chip">{t("games.practice")}</span>}
            <div className="ml-auto flex gap-1">
              <button className="btn-ghost !px-3" onClick={() => setPaused((p) => !p)} aria-label={paused ? t("kanche.resume") : t("kanche.pause")}>
                {paused ? <PlayIcon size={16} /> : <Pause size={16} />}
              </button>
              <button className="btn-ghost !px-3" onClick={() => void start()} aria-label={t("kanche.restart")}><RotateCcw size={16} /></button>
              <button className="btn-ghost !px-3" onClick={() => void toggleFs()} aria-label="Fullscreen">{fs ? <Shrink size={16} /> : <Expand size={16} />}</button>
              <button className="btn-ghost !px-3" onClick={() => { setPhase("setup"); setPaused(false); }}>{t("games.exit")}</button>
            </div>
          </div>
          {paused && <p className="notice-warn" role="status">{t("kanche.pause")}</p>}
          <Play key={runKey} seed={seed} difficulty={difficulty} paused={paused} mode={mode} who={labelOf(turn)} onFinish={finish} say={say} sfx={sfx} />
          {caption && <p className="flex items-center gap-1 text-center text-xs muted" role="status" aria-live="polite"><Volume2 size={12} />{caption}</p>}
        </div>
      )}

      {phase === "result" && outcomes[0] && (
        <div className="card-pad space-y-3 text-center" role="status">
          <h2 className="display text-2xl font-bold">{t("kanche.final")}</h2>
          <div className="flex justify-center gap-6">
            {outcomes.map((o, i) => (
              <div key={i}>
                <p className="label">{labelOf(i)}</p>
                <p className="display tnum text-4xl font-bold">{o.score}</p>
                <p className="text-xs muted">{t("games.accuracy")} {o.accuracy}%</p>
              </div>
            ))}
            {mode === "bot" && (
              <div>
                <p className="label">{computerLabel} · BOT</p>
                <p className="display tnum text-4xl font-bold">{bot}</p>
              </div>
            )}
          </div>
          {winner && <p className="display text-lg font-bold">{winner}</p>}
          {!outcomes[0].valid && mode !== "practice" && <p className="notice-bad">{t("games.invalidAttempt")}</p>}
          {mode === "ranked" && challenge && <RankedSubmit challenge={challenge} inputs={outcomes[0].inputs} score={outcomes[0].score} />}
          <p className="text-xs muted">{t("games.unranked")}</p>
          <div className="flex gap-2">
            <button className="btn-primary flex-1" onClick={() => void start()}><RotateCcw size={16} /> {t("kanche.restart")}</button>
            <button className="btn-ghost flex-1" onClick={() => setPhase("setup")}>{t("games.exit")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
