import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import {
  MARBLE_R, MAX_SPEED, PRECISION_RADIUS, SHOTS_PER_PLAYER, WALL_R, applyResult, chooseBotShot, mulberry32, newMatch,
  shotFromDrag, shotVelocity, simulateShot, type Difficulty, type Match, type Mode, type Shot, type ShotResult,
} from "./engine";
import { useI18n } from "@/i18n";
import { usePrefs } from "@/prefs/PrefsProvider";
import { playSfx, speak } from "@/audio/audio";
import { recordBest } from "@/games/scores";

type Frames = NonNullable<ShotResult["frames"]>;

const MAX_DRAG = 0.55; // world units of pull for 100% power

function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

export interface KancheEmbed {
  seed: number;
  difficulty: Difficulty;
  paused?: boolean;
  onFinish: (shots: Shot[]) => void;
}

export function KancheGame({ embed }: { embed?: KancheEmbed } = {}) {
  const { t, info } = useI18n();
  const { prefs } = usePrefs();
  const [mode, setMode] = useState<Mode>("solo");
  const [difficulty, setDifficulty] = useState<Difficulty>(embed?.difficulty ?? "medium");
  const [match, setMatch] = useState<Match>(() => newMatch("solo", embed?.difficulty ?? "medium", embed?.seed ?? randomSeed(), ["", ""]));
  const [pausedLocal, setPaused] = useState(false);
  const paused = pausedLocal || !!embed?.paused;
  const [busy, setBusy] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [kb, setKb] = useState<Shot>({ angle: 256, power: 60 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const framesRef = useRef<{ frames: Frames; i: number } | null>(null);
  const dragRef = useRef<{ sx: number; sy: number; cx: number; cy: number } | null>(null);
  const pausedRef = useRef(false);
  const matchRef = useRef(match);
  matchRef.current = match;
  pausedRef.current = paused;

  const names = useMemo<[string, string]>(
    () => [t("kanche.playerOne"), mode === "bot" ? t("kanche.bot") : t("kanche.playerTwo")],
    [mode, t],
  );
  const nameOf = (i: number) => (mode === "solo" ? names[0] : names[i]);

  const say = useCallback(
    (text: string) => {
      setAnnounce(text); // caption + screen-reader live region always
      if (prefs.voice) speak(text, info.speech, prefs.speechRate, prefs.volume);
    },
    [prefs.voice, prefs.speechRate, prefs.volume, info.speech],
  );

  const reset = useCallback((m: Mode, d: Difficulty) => {
    framesRef.current = null;
    setBusy(false);
    setPaused(false);
    setMatch(newMatch(m, d, randomSeed(), ["", ""]));
  }, []);

  // ------------------------------------------------------------- render
  const draw = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    const dpr = window.devicePixelRatio || 1;
    const size = cv.clientWidth;
    if (cv.width !== Math.round(size * dpr)) {
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = size / 2 / (WALL_R + 0.04);
    const X = (x: number) => size / 2 + x * scale;
    const Y = (y: number) => size / 2 - y * scale;
    const m = matchRef.current;
    const dark = document.documentElement.classList.contains("dark");

    g.clearRect(0, 0, size, size);
    // arena: packed earth
    g.fillStyle = dark ? "#2a1d14" : "#d9b98a";
    g.beginPath(); g.arc(X(0), Y(0), WALL_R * scale, 0, Math.PI * 2); g.fill();
    g.strokeStyle = dark ? "#5b4331" : "#8a5a34"; g.lineWidth = 5;
    g.stroke();
    // ring (ring-out line)
    g.setLineDash([8, 7]); g.strokeStyle = "#f59e0b"; g.lineWidth = 3;
    g.beginPath(); g.arc(X(0), Y(0), m.world.ring * scale, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    // precision zone
    g.strokeStyle = "rgba(180,83,47,.5)"; g.lineWidth = 1.5;
    g.beginPath(); g.arc(X(0), Y(0), PRECISION_RADIUS * scale, 0, Math.PI * 2); g.stroke();

    let shooter: [number, number] = [m.world.shooter.x, m.world.shooter.y];
    let targets: Array<[number, number, boolean]> = m.world.targets.map((t2) => [t2.x, t2.y, t2.out]);
    const fr = framesRef.current;
    if (fr) {
      const f = fr.frames[Math.min(fr.i, fr.frames.length - 1)];
      shooter = f.shooter;
      targets = f.targets;
    }
    const marble = (x: number, y: number, color: string, shine: string) => {
      const r = MARBLE_R * scale;
      g.fillStyle = "rgba(0,0,0,.22)"; g.beginPath(); g.ellipse(X(x) + r * 0.2, Y(y) + r * 0.35, r, r * 0.8, 0, 0, Math.PI * 2); g.fill();
      const grad = g.createRadialGradient(X(x) - r * 0.35, Y(y) - r * 0.35, r * 0.1, X(x), Y(y), r);
      grad.addColorStop(0, shine); grad.addColorStop(1, color);
      g.fillStyle = grad; g.beginPath(); g.arc(X(x), Y(y), r, 0, Math.PI * 2); g.fill();
    };
    const palette: Array<[string, string]> = [["#2775ca", "#cfe4ff"], ["#18794e", "#c9f5de"], ["#b4532f", "#ffd9c7"], ["#7a3fb0", "#eadcff"], ["#d29a00", "#fff0b8"], ["#1b2a24", "#9fb3aa"], ["#c43b6b", "#ffd6e5"]];
    targets.forEach(([x, y, out], i) => {
      if (!out) marble(x, y, palette[i % palette.length][0], palette[i % palette.length][1]);
    });
    marble(shooter[0], shooter[1], "#f59e0b", "#fff7e0");

    // aim guide (only when a human can shoot)
    const human = !m.finished && !m.players[m.turn].isBot && !fr;
    if (human) {
      let shot: Shot | null = null;
      const d = dragRef.current;
      if (d) shot = shotFromDrag((d.cx - d.sx) / scale, -(d.cy - d.sy) / scale, MAX_DRAG);
      else shot = kb;
      if (shot) {
        const [vx, vy] = shotVelocity(shot);
        const len = (Math.hypot(vx, vy) / MAX_SPEED) * 0.9;
        const ux = vx / Math.hypot(vx, vy);
        const uy = vy / Math.hypot(vx, vy);
        g.setLineDash([4, 6]); g.strokeStyle = "#b4532f"; g.lineWidth = 3;
        g.beginPath(); g.moveTo(X(shooter[0]), Y(shooter[1])); g.lineTo(X(shooter[0] + ux * len), Y(shooter[1] + uy * len)); g.stroke(); g.setLineDash([]);
        g.fillStyle = "#b4532f"; g.font = "bold 12px DM Sans, sans-serif";
        g.fillText(`${shot.power}%`, X(shooter[0]) + 12, Y(shooter[1]) - 12);
      }
    }
  }, [kb]);

  // animation loop: plays shot frames; idles otherwise
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (ts: number) => {
      const fr = framesRef.current;
      if (fr && !pausedRef.current && ts - last > 1000 / 60) {
        last = ts;
        fr.i += prefs.reduceMotion ? 6 : 1;
      }
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [draw, prefs.reduceMotion]);

  // ------------------------------------------------------------- shooting
  const fire = useCallback(
    (shot: Shot) => {
      const m = matchRef.current;
      if (m.finished || framesRef.current) return;
      const result = simulateShot(m.world, shot, { frames: true });
      framesRef.current = { frames: result.frames as Frames, i: 0 };
      setBusy(true);
      playSfx("release", prefs.sfx ? prefs.volume : 0);
      const duration = Math.max(200, ((result.frames?.length ?? 1) / 60) * 1000 / (prefs.reduceMotion ? 6 : 1));
      const finish = () => {
        // wait out a pause without losing the result
        if (pausedRef.current) return void setTimeout(finish, 150);
        framesRef.current = null;
        const who = m.turn;
        const next = applyResult(m, shot, result);
        setMatch(next);
        setBusy(false);
        const vol = prefs.sfx ? prefs.volume : 0;
        if (result.knockedOut > 0) playSfx("out", vol);
        else if (result.touched) playSfx("hit", vol);
        const nm = m.mode === "solo" ? names[0] : names[who];
        say(`${nm}: +${result.points}`);
        if (next.finished) {
          const best = Math.max(...next.players.map((p) => p.score));
          if (embed) embed.onFinish(next.players[0].shots);
          else recordBest("kanche", next.mode, next.difficulty, next.players[0].score);
          playSfx(best > 0 ? "win" : "lose", vol);
        }
      };
      setTimeout(finish, duration);
    },
    [names, prefs.sfx, prefs.volume, prefs.reduceMotion, say],
  );

  // bot turns
  useEffect(() => {
    if (match.finished || busy || paused) return;
    const p = match.players[match.turn];
    if (!p.isBot) return;
    const id = setTimeout(() => {
      const shot = chooseBotShot(matchRef.current.world, matchRef.current.difficulty, mulberry32(randomSeed()));
      fire(shot);
    }, 800);
    return () => clearTimeout(id);
  }, [match, busy, paused, fire]);

  // announce human turn
  useEffect(() => {
    if (!match.finished && !match.players[match.turn].isBot && match.shotsTaken === 0) say(t("kanche.aim"));
  }, [match.seed, mode]);

  // ------------------------------------------------------------- input
  const canHumanShoot = !match.finished && !busy && !paused && !match.players[match.turn].isBot;
  const pos = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    return { cx: e.clientX - r.left, cy: e.clientY - r.top };
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canHumanShoot) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pos(e);
    dragRef.current = { sx: p.cx, sy: p.cy, ...p };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      const p = pos(e);
      dragRef.current = { ...dragRef.current, ...p };
    }
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d || !canHumanShoot) return;
    const size = e.currentTarget.clientWidth;
    const scale = size / 2 / (WALL_R + 0.04);
    const shot = shotFromDrag((d.cx - d.sx) / scale, -(d.cy - d.sy) / scale, MAX_DRAG);
    if (shot) fire(shot);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (!canHumanShoot) return;
    const step = e.shiftKey ? 16 : 4;
    if (e.key === "ArrowLeft") setKb((k) => ({ ...k, angle: (k.angle + step) % 1024 }));
    else if (e.key === "ArrowRight") setKb((k) => ({ ...k, angle: (k.angle - step + 1024) % 1024 }));
    else if (e.key === "ArrowUp" || e.key === "+") setKb((k) => ({ ...k, power: Math.min(100, k.power + 5) }));
    else if (e.key === "ArrowDown" || e.key === "-") setKb((k) => ({ ...k, power: Math.max(5, k.power - 5) }));
    else if (e.key === "Enter" || e.key === " ") fire(kb);
    else return;
    e.preventDefault();
  };

  const turnName = nameOf(match.turn);
  const winner = match.finished
    ? match.players.length === 1
      ? null
      : match.players[0].score === match.players[1].score
        ? "tie"
        : match.players[0].score > match.players[1].score
          ? 0
          : 1
    : null;
  const shotsLeft = match.finished ? 0 : SHOTS_PER_PLAYER - match.players[match.turn].shots.length;

  return (
    <div className="space-y-3">
      {!embed && (
      <div className="card-pad space-y-3">
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Mode">
          {(["solo", "bot", "local"] as Mode[]).map((m) => (
            <button key={m} className={mode === m ? "btn-primary" : "btn-soft"} aria-pressed={mode === m} onClick={() => { setMode(m); reset(m, difficulty); }}>
              <span className="text-xs leading-tight">{t(`kanche.mode.${m}` as const)}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2" role="group" aria-label={t("kanche.difficulty")}>
          <span className="label">{t("kanche.difficulty")}</span>
          {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
            <button key={d} className={difficulty === d ? "btn-primary !min-h-[40px]" : "btn-soft !min-h-[40px]"} aria-pressed={difficulty === d} onClick={() => { setDifficulty(d); reset(mode, d); }}>
              {t(`kanche.${d}` as const)}
            </button>
          ))}
        </div>
      </div>
      )}

      <div className="card-pad">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          {match.players.map((p, i) => (
            <div key={i} className="chip" style={!match.finished && match.turn === i ? { outline: "2px solid var(--primary)" } : undefined}>
              {nameOf(i)}{p.isBot ? " (bot)" : ""}: <span className="tnum">{p.score}</span>
            </div>
          ))}
          <div className="chip tnum">{t("kanche.shotsLeft")}: {shotsLeft}</div>
        </div>

        <div ref={wrapRef} className="relative mx-auto w-full max-w-[520px]">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="application"
            aria-label={`${t("kanche.name")}. ${t("kanche.aim")} Arrow keys aim, plus and minus change power, Enter shoots.`}
            className="aspect-square w-full touch-none select-none rounded-full"
            style={{ cursor: canHumanShoot ? "crosshair" : "default" }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => { dragRef.current = null; }}
            onKeyDown={onKey}
          />
        </div>

        <p className="mt-2 min-h-[1.5rem] text-center text-sm" role="status" aria-live="polite">
          {match.finished ? "" : busy ? "…" : `${turnName}: ${t("kanche.aim")}`}
        </p>
        <p className="sr-only" aria-live="polite">{announce}</p>
        {!match.finished && <p className="text-center text-xs muted">{announce}</p>}

        {match.finished && (
          <div className="notice mt-2 text-center" role="status">
            <p className="display text-lg font-bold">
              {winner === null ? `${t("kanche.final")}: ${match.players[0].score}` : winner === "tie" ? t("kanche.tie") : `${nameOf(winner)} ${t("kanche.wins")}`}
            </p>
            <p className="text-xs muted">{t("games.unranked")}</p>
          </div>
        )}

        <div className="mt-3 flex gap-2">
          <button className="btn-soft flex-1" onClick={() => setPaused((p) => !p)} disabled={match.finished}>
            {paused ? <Play size={16} /> : <Pause size={16} />}
            {paused ? t("kanche.resume") : t("kanche.pause")}
          </button>
          {!embed && (
            <button className="btn-primary flex-1" onClick={() => reset(mode, difficulty)}>
              <RotateCcw size={16} /> {t("kanche.restart")}
            </button>
          )}
        </div>
        {canHumanShoot && (
          <div className="mt-2 flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => fire(kb)}>Shoot ({kb.power}%)</button>
          </div>
        )}
      </div>
    </div>
  );
}
