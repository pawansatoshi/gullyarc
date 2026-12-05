import { useRef, useState } from "react";
import { DISTANCE, MIN_MS_PER_STONE, ROUNDS, STONES, THROWS_PER_ROUND, simulateThrow, tagTime, type PitthuInput, type ThrowResult } from "./engine";
import type { PlayProps } from "../ui/GameFrame";
import { Slider, useRaf } from "../ui/controls";
import { DAY, NIGHT, drawGround, drawHut, drawMarble, drawSky, drawTree, isDark, setupCanvas, text } from "../ui/scene";
import { mulberry32 } from "../core";
import { useI18n } from "@/i18n";

type Phase = "throw" | "flying" | "rebuild" | "between";

export function PitthuPlay({ seed, difficulty, paused, onFinish, say, sfx }: PlayProps) {
  const { t } = useI18n();
  const [round, setRound] = useState(0);
  const [throwIdx, setThrowIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("throw");
  const [aim, setAim] = useState(0);
  const [power, setPower] = useState(55);
  const [last, setLast] = useState<ThrowResult | null>(null);
  const [score, setScore] = useState(0);
  const inputs = useRef<PitthuInput[]>([]);
  const cv = useRef<HTMLCanvasElement>(null);
  const ball = useRef<{ t0: number; res: ThrowResult } | null>(null);
  const rebuild = useRef<{ stones: Array<{ x: number; y: number; done: boolean }>; next: number; t0: number; tag: number; knocked: number } | null>(null);
  const [, force] = useState(0);
  const repaint = () => force((n) => n + 1);

  const endRound = (pts: number) => {
    setScore((s) => s + pts);
    setPhase("between");
    setTimeout(() => {
      if (round + 1 >= ROUNDS) onFinish({ inputs: inputs.current });
      else {
        setRound((r) => r + 1);
        setThrowIdx(0);
        setLast(null);
        setPhase("throw");
        say(t("pitthu.aim"));
      }
    }, 1200);
  };

  const doThrow = () => {
    if (paused || phase !== "throw") return;
    const res = simulateThrow(seed, round, throwIdx, difficulty, aim, power);
    inputs.current.push({ k: "throw", aim, power });
    ball.current = { t0: performance.now(), res };
    setLast(res);
    setPhase("flying");
    sfx("release");
    setTimeout(() => {
      ball.current = null;
      if (res.hit) {
        sfx("hit");
        const rnd = mulberry32((seed ^ (round * 7919)) >>> 0);
        const stones = Array.from({ length: res.knocked }, () => ({ x: 0.1 + rnd() * 0.8, y: 0.15 + rnd() * 0.6, done: false }));
        rebuild.current = { stones, next: 0, t0: performance.now(), tag: tagTime(seed, round, difficulty), knocked: res.knocked };
        setPhase("rebuild");
        say(t("pitthu.rebuild"));
      } else if (throwIdx + 1 >= THROWS_PER_ROUND) {
        sfx("lose");
        say(t("pitthu.missAll"));
        endRound(0);
      } else {
        setThrowIdx((i) => i + 1);
        setPhase("throw");
        say(res.reach < DISTANCE ? t("pitthu.short") : t("pitthu.miss"));
      }
      repaint();
    }, 900);
  };

  const finishRebuild = (ms: number) => {
    const rb = rebuild.current;
    if (!rb) return;
    const clamped = Math.max(ms, rb.knocked * MIN_MS_PER_STONE);
    inputs.current.push({ k: "rebuild", ms: Math.round(clamped) });
    const ok = clamped < rb.tag;
    rebuild.current = null;
    const pts = rb.knocked * 10 + (ok ? 30 + Math.round(((rb.tag - clamped) / rb.tag) * 40) : 0);
    sfx(ok ? "out" : "lose");
    say(ok ? t("pitthu.lagori") : t("pitthu.tagged"));
    endRound(pts);
  };

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rb = rebuild.current;
    if (!rb || paused) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    const s = rb.stones[rb.next];
    if (s && Math.hypot((px - s.x) * r.width, (py - s.y) * r.height) < 34) {
      s.done = true;
      rb.next++;
      sfx("click");
      if (rb.next >= rb.stones.length) finishRebuild(performance.now() - rb.t0);
    }
  };

  useRaf(() => {
    const rb = rebuild.current;
    if (rb && !paused && performance.now() - rb.t0 > rb.tag) finishRebuild(rb.tag + 1);
    const el = cv.current;
    if (!el) return;
    const c = setupCanvas(el, 0.7);
    if (!c) return;
    const { g, w, h } = c;
    const p = isDark() ? NIGHT : DAY;
    const horizon = h * 0.38;
    drawSky(g, w, horizon, p);
    drawGround(g, w, h, horizon, p);
    drawHut(g, w * 0.15, horizon + 4, 24, p);
    drawTree(g, w * 0.9, horizon + 6, 50, p);
    const cx = w / 2;
    const stackY = h * 0.5;
    const knockedNow = rb ? rb.stones.length : last?.hit && phase !== "throw" ? last.knocked : 0;
    const standing = STONES - (phase === "rebuild" || phase === "between" ? knockedNow : 0);
    const rebuiltCount = rb ? rb.stones.filter((s) => s.done).length : 0;
    const totalStanding = phase === "rebuild" ? STONES - knockedNow + rebuiltCount : phase === "between" && last?.hit ? STONES : standing;
    const cols = ["#8a5a3c", "#a06a45", "#7a4d33", "#b17a52", "#8e5e40", "#a67048", "#946245"];
    for (let i = 0; i < totalStanding; i++) {
      const wd = 56 - i * 5;
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.roundRect(cx - wd / 2, stackY - i * 11, wd, 10, 3); g.fill();
    }
    // thrower and ball
    const tx = cx;
    const ty = h * 0.9;
    g.fillStyle = "#2b3a67"; g.fillRect(tx - 9, ty - 34, 18, 30);
    g.fillStyle = "#e6b88a"; g.beginPath(); g.arc(tx, ty - 42, 8, 0, Math.PI * 2); g.fill();
    let bx = tx;
    let by = ty - 20;
    if (ball.current) {
      const f = Math.min(1, (performance.now() - ball.current.t0) / 800);
      const res = ball.current.res;
      const reach = Math.min(1.3, res.reach / DISTANCE);
      bx = tx + (res.lateral / 1.2) * 60 * f;
      by = ty - 20 - (ty - 20 - stackY) * reach * f - Math.sin(f * Math.PI) * 40;
    }
    if (phase !== "rebuild") drawMarble(g, bx, by, 9, "#c43b6b", "#ffd6e5");
    // rebuild phase
    if (rb) {
      rb.stones.forEach((s, i) => {
        if (s.done) return;
        const sx = s.x * w;
        const sy = s.y * h;
        g.fillStyle = i === rb.next ? "#f59e0b" : "#8a5a3c";
        g.beginPath(); g.roundRect(sx - 24, sy - 9, 48, 18, 5); g.fill();
        text(g, String(i + 1), sx, sy + 5, 13, "#fff", "center");
      });
      const frac = Math.min(1, (performance.now() - rb.t0) / rb.tag);
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(10, h - 14, w - 20, 8);
      g.fillStyle = frac > 0.8 ? "#b42318" : "#f59e0b"; g.fillRect(10, h - 14, (w - 20) * frac, 8);
      drawMarble(g, 10 + (w - 20) * frac, h - 10, 8, "#c43b6b", "#ffd6e5");
    }
    text(g, `${t("kanche.score")} ${score}`, 10, 18, 14, "#1b2a24");
    text(g, `${Math.min(round + 1, ROUNDS)}/${ROUNDS}`, w - 10, 18, 14, "#1b2a24", "right");
  }, true);

  return (
    <div className="space-y-2">
      <canvas ref={cv} className="w-full touch-none rounded-2xl" onPointerDown={onPointer} role="img" aria-label={`${t("pitthu.name")}. ${t("pitthu.aim")}`} style={{ border: "1px solid var(--line)" }} />
      <div className="card-pad space-y-2">
        {phase === "rebuild" ? (
          <p className="text-sm font-semibold">{t("pitthu.rebuild")}</p>
        ) : (
          <>
            <Slider label={t("pitthu.aimLabel")} min={-30} max={30} value={aim} onChange={setAim} suffix="°" disabled={phase !== "throw"} />
            <Slider label={t("gilli.power")} min={1} max={100} value={power} onChange={setPower} suffix="%" disabled={phase !== "throw"} />
            <button className="btn-primary w-full" onClick={doThrow} disabled={paused || phase !== "throw"}>{t("pitthu.throw")} ({THROWS_PER_ROUND - throwIdx})</button>
          </>
        )}
      </div>
    </div>
  );
}
