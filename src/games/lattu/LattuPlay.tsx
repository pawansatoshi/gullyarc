import { useEffect, useRef, useState } from "react";
import { ATTEMPTS, FPS, MIN_TAP_GAP, SWEET_RELEASE, simulateAttempt, type AttemptResult, type LattuInput, type Tap } from "./engine";
import type { PlayProps } from "../ui/GameFrame";
import { MeterBar, Slider, useMeter, useRaf } from "../ui/controls";
import { DAY, NIGHT, drawGround, drawHut, drawSky, isDark, setupCanvas, text } from "../ui/scene";
import { useI18n } from "@/i18n";

type Phase = "launch" | "spin" | "after";
const RELEASE_WINDOW = { easy: 420, medium: 300, hard: 190 } as const;

export function LattuPlay({ seed, difficulty, paused, onFinish, say, sfx }: PlayProps) {
  const { t } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>("launch");
  const [pull, setPull] = useState(80);
  const [tilt, setTilt] = useState(0);
  const [score, setScore] = useState(0);
  const [lastSeconds, setLastSeconds] = useState<number | null>(null);
  const inputs = useRef<LattuInput[]>([]);
  const spin = useRef<{ launch: LattuInput["launch"]; taps: Tap[]; t0: number; pausedAt?: number; offset: number; res?: AttemptResult } | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const meter = useMeter({ easy: 0.7, medium: 1, hard: 1.4 }[difficulty], !paused && phase === "launch");

  const release = () => {
    if (paused || phase !== "launch") return;
    const launch = { pull, release: Math.round(meter.ref.current), tilt };
    spin.current = { launch, taps: [], t0: performance.now(), offset: 0 };
    setPhase("spin");
    sfx("release");
    say(t("lattu.balance"));
  };

  const nudge = (dir: -1 | 1) => {
    const s = spin.current;
    if (!s || paused || phase !== "spin") return;
    const f = Math.floor(((performance.now() - s.t0 - s.offset) / 1000) * FPS);
    const lastTap = s.taps[s.taps.length - 1];
    if (lastTap && f < lastTap.f + MIN_TAP_GAP) return;
    if (s.res && f >= s.res.frames) return;
    s.taps.push({ f, dir });
    sfx("click");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") nudge(-1);
      else if (e.key === "ArrowRight") nudge(1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // pausing freezes the spin clock
  useEffect(() => {
    const s = spin.current;
    if (!s) return;
    if (paused) s.pausedAt = performance.now();
    else if (s.pausedAt) {
      s.offset += performance.now() - s.pausedAt;
      s.pausedAt = undefined;
    }
  }, [paused]);

  useRaf(() => {
    const s = spin.current;
    let tiltNow = tilt / 100 * 0.5;
    let omegaNow = 0;
    let secs = 0;
    if (s && phase === "spin" && !paused) {
      const f = Math.floor(((performance.now() - s.t0 - s.offset) / 1000) * FPS);
      const res = simulateAttempt(seed, attempt, difficulty, { launch: s.launch, taps: s.taps });
      s.res = res;
      const idx = Math.min(res.trace.length - 1, Math.floor(f / 6));
      tiltNow = res.trace[idx][1];
      omegaNow = res.trace[idx][2];
      secs = Math.min(f, res.frames) / FPS;
      if (f >= res.frames) {
        const input: LattuInput = { launch: s.launch, taps: s.taps };
        inputs.current.push(input);
        spin.current = null;
        setPhase("after");
        setScore((v) => v + res.points);
        setLastSeconds(res.seconds);
        sfx(res.seconds > 12 ? "win" : "lose");
        say(`${res.seconds.toFixed(1)} s`);
        setTimeout(() => {
          if (attempt + 1 >= ATTEMPTS) onFinish({ inputs: inputs.current });
          else {
            setAttempt((a) => a + 1);
            setPhase("launch");
            say(t("lattu.pull"));
          }
        }, 1400);
      }
    }
    const el = cv.current;
    if (!el) return;
    const c = setupCanvas(el, 0.72);
    if (!c) return;
    const { g, w, h } = c;
    const p = isDark() ? NIGHT : DAY;
    const horizon = h * 0.5;
    drawSky(g, w, horizon, p);
    drawGround(g, w, h, horizon, p);
    drawHut(g, w * 0.82, horizon + 4, 30, p);
    // spinning top
    const cx = w / 2;
    const gy = h * 0.78;
    g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(cx, gy + 4, 36, 8, 0, 0, Math.PI * 2); g.fill();
    g.save();
    g.translate(cx, gy);
    g.rotate(tiltNow);
    const spinPhase = (performance.now() / 1000) * omegaNow;
    g.fillStyle = "#b4532f";
    g.beginPath(); g.moveTo(0, 2); g.lineTo(-30, -52); g.quadraticCurveTo(0, -68, 30, -52); g.closePath(); g.fill();
    g.fillStyle = "#f59e0b"; g.fillRect(-22 + Math.sin(spinPhase) * 8, -42, 8, 18);
    g.fillStyle = "#18794e"; g.fillRect(2 + Math.sin(spinPhase + 2) * 8, -42, 8, 18);
    g.fillStyle = "#6b4426"; g.fillRect(-3, -86, 6, 22);
    g.restore();
    text(g, `${t("kanche.score")} ${score}`, 10, 18, 14, "#1b2a24");
    text(g, `${secs.toFixed(1)} s`, w - 10, 18, 14, "#1b2a24", "right");
    if (phase === "spin") {
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(10, h - 16, w - 20, 8);
      g.fillStyle = "#18794e"; g.fillRect(10, h - 16, Math.min(1, omegaNow / 54) * (w - 20), 8);
    }
  }, true);

  return (
    <div className="space-y-2">
      <canvas
        ref={cv}
        className="w-full touch-none rounded-2xl"
        role="img"
        aria-label={`${t("lattu.name")}. ${t("lattu.balance")}`}
        style={{ border: "1px solid var(--line)" }}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          nudge(e.clientX - r.left < r.width / 2 ? -1 : 1);
        }}
      />
      <div className="card-pad space-y-2">
        {phase === "launch" && (
          <>
            <MeterBar value={meter.value} sweet={SWEET_RELEASE} window={RELEASE_WINDOW[difficulty]} label={t("lattu.meter")} />
            <Slider label={t("lattu.pullLabel")} min={1} max={100} value={pull} onChange={setPull} suffix="%" />
            <Slider label={t("lattu.tiltLabel")} min={-50} max={50} value={tilt} onChange={setTilt} />
            <button className="btn-primary w-full" onClick={release} disabled={paused}>{t("lattu.release")} ({attempt + 1}/{ATTEMPTS})</button>
          </>
        )}
        {phase === "spin" && (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-soft !min-h-[64px] text-lg" onClick={() => nudge(-1)} aria-label={t("lattu.left")}>◀ {t("lattu.left")}</button>
            <button className="btn-soft !min-h-[64px] text-lg" onClick={() => nudge(1)} aria-label={t("lattu.right")}>{t("lattu.right")} ▶</button>
          </div>
        )}
        {phase === "after" && <p className="text-center text-sm font-semibold">{lastSeconds?.toFixed(1)} s</p>}
      </div>
    </div>
  );
}
