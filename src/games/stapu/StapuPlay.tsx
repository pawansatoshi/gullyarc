import { useRef, useState } from "react";
import { BEAT_MS, BOX_LEN, HOPS, HOP_TOLERANCE, LEVELS, LIVES, resolveThrow, type StapuInput } from "./engine";
import type { PlayProps } from "../ui/GameFrame";
import { Slider, useRaf } from "../ui/controls";
import { DAY, NIGHT, drawGround, drawSky, drawTree, isDark, setupCanvas, text } from "../ui/scene";
import { useI18n } from "@/i18n";

type Phase = "throw" | "flying" | "hop" | "between";

export function StapuPlay({ seed, difficulty, paused, onFinish, say, sfx }: PlayProps) {
  const { t } = useI18n();
  const [level, setLevel] = useState(1);
  const [lives, setLives] = useState(LIVES);
  const [phase, setPhase] = useState<Phase>("throw");
  const [aim, setAim] = useState(0);
  const [power, setPower] = useState(Math.round(0.5 / 0.0685));
  const [score, setScore] = useState(0);
  const tries = useRef(0);
  const inputs = useRef<StapuInput[]>([]);
  const cv = useRef<HTMLCanvasElement>(null);
  const marker = useRef<{ x: number; d: number; t0: number } | null>(null);
  const hop = useRef<{ t0: number; devs: number[]; idx: number } | null>(null);
  const beat = BEAT_MS[difficulty];

  const next = (ok: boolean, lvl: number, lv: number) => {
    setPhase("between");
    setTimeout(() => {
      if (lv <= 0 || lvl > LEVELS) {
        onFinish({ inputs: inputs.current });
        return;
      }
      if (ok) tries.current = 0;
      setPhase("throw");
      say(`${t("stapu.level")} ${lvl}`);
    }, 1000);
  };

  const doThrow = () => {
    if (paused || phase !== "throw") return;
    tries.current += 1;
    const o = resolveThrow(seed, level, tries.current, difficulty, aim, power);
    inputs.current.push({ k: "throw", aim, power });
    marker.current = { x: o.lateral, d: o.distance, t0: performance.now() };
    setPhase("flying");
    sfx("release");
    setTimeout(() => {
      const good = o.box === level && !o.onLine;
      if (good) {
        sfx("hit");
        hop.current = { t0: performance.now() + beat, devs: [], idx: 0 };
        setPhase("hop");
        say(t("stapu.hop"));
      } else {
        sfx("lose");
        say(o.onLine ? t("stapu.onLine") : t("stapu.missBox"));
        const lv = lives - 1;
        setLives(lv);
        next(false, level, lv);
      }
    }, 800);
  };

  const finishHops = (devs: number[]) => {
    hop.current = null;
    inputs.current.push({ k: "hop", devs });
    const worst = Math.max(...devs.map((d) => Math.abs(d)));
    if (worst > HOP_TOLERANCE[difficulty]) {
      sfx("lose");
      say(t("stapu.lateHop"));
      const lv = lives - 1;
      setLives(lv);
      next(false, level, lv);
    } else {
      sfx("out");
      const pts = 100 + Math.round(devs.reduce((s, d) => s + (1 - Math.abs(d) / HOP_TOLERANCE[difficulty]) * 5, 0));
      setScore((s) => s + pts + (level === LEVELS ? lives * 50 : 0));
      const nl = level + 1;
      setLevel(nl);
      next(true, nl, lives);
    }
  };

  const tap = () => {
    const h = hop.current;
    if (!h || paused) return;
    const target = h.t0 + h.idx * beat;
    const dev = Math.round(Math.max(-600, Math.min(600, performance.now() - target)));
    h.devs.push(dev);
    h.idx++;
    sfx("click");
    if (h.idx >= HOPS) finishHops(h.devs);
  };

  useRaf(() => {
    const h = hop.current;
    // a beat that passes without a tap counts as a late hop
    if (h && !paused && performance.now() > h.t0 + h.idx * beat + 600) {
      h.devs.push(600);
      h.idx++;
      if (h.idx >= HOPS) finishHops(h.devs);
    }
    const el = cv.current;
    if (!el) return;
    const c = setupCanvas(el, 0.95);
    if (!c) return;
    const { g, w, h: H } = c;
    const p = isDark() ? NIGHT : DAY;
    const horizon = H * 0.18;
    drawSky(g, w, horizon, p);
    drawGround(g, w, H, horizon, p);
    drawTree(g, w * 0.1, horizon + 8, 46, p);
    // court: boxes stacked toward the top, box 1 at the bottom
    const bw = Math.min(150, w * 0.42);
    const bh = (H - horizon - 50) / LEVELS;
    const x0 = w / 2 - bw / 2;
    const yOf = (i: number) => H - 20 - (i + 1) * bh; // top of box i (0-based)
    for (let i = 0; i < LEVELS; i++) {
      g.fillStyle = i + 1 === level ? "rgba(245,158,11,.38)" : "rgba(255,255,255,.18)";
      g.fillRect(x0, yOf(i), bw, bh);
      g.strokeStyle = "#f4ead9"; g.lineWidth = 3; g.strokeRect(x0, yOf(i), bw, bh);
      text(g, String(i + 1), x0 + bw / 2, yOf(i) + bh / 2 + 8, 22, "#f4ead9", "center");
    }
    // marker
    const m = marker.current;
    if (m) {
      const f = Math.min(1, (performance.now() - m.t0) / 700);
      const px = w / 2 + m.x * bw * f;
      const py = H - 20 - (m.d / BOX_LEN) * bh * f - Math.sin(f * Math.PI) * 30;
      g.fillStyle = "#c43b6b"; g.beginPath(); g.arc(px, py, 8, 0, Math.PI * 2); g.fill();
    }
    // hopper
    if (h) {
      const sinceStart = performance.now() - h.t0;
      const idx = Math.max(0, Math.min(HOPS - 1, Math.floor(sinceStart / beat) + 0));
      const boxIdx = Math.min(LEVELS - 1, idx);
      const hy = yOf(boxIdx) + bh / 2 - Math.abs(Math.sin(((sinceStart % beat) / beat) * Math.PI)) * 16;
      g.fillStyle = "#2b3a67"; g.fillRect(w / 2 - 8, hy - 26, 16, 26);
      g.fillStyle = "#e6b88a"; g.beginPath(); g.arc(w / 2, hy - 34, 7, 0, Math.PI * 2); g.fill();
      // beat ring
      const phaseT = ((sinceStart % beat) + beat) % beat / beat;
      g.strokeStyle = "#18794e"; g.lineWidth = 4;
      g.beginPath(); g.arc(w - 40, 50, 12 + (1 - phaseT) * 20, 0, Math.PI * 2); g.stroke();
      text(g, `${Math.min(h.idx + 1, HOPS)}/${HOPS}`, w - 40, 55, 12, "#1b2a24", "center");
    }
    text(g, `${t("kanche.score")} ${score}`, 10, 18, 14, "#1b2a24");
    text(g, `${t("stapu.level")} ${Math.min(level, LEVELS)}/${LEVELS}  ${"♥".repeat(Math.max(0, lives))}`, w - 10, 18, 14, "#1b2a24", "right");
  }, true);

  return (
    <div className="space-y-2">
      <canvas ref={cv} className="w-full touch-none rounded-2xl" onPointerDown={() => tap()} role="img" aria-label={`${t("stapu.name")}. ${t("stapu.aim")}`} style={{ border: "1px solid var(--line)" }} />
      <div className="card-pad space-y-2">
        {phase === "hop" ? (
          <button className="btn-primary !min-h-[72px] w-full text-xl" onClick={tap}>{t("stapu.hopButton")}</button>
        ) : (
          <>
            <Slider label={t("pitthu.aimLabel")} min={-50} max={50} value={aim} onChange={setAim} disabled={phase !== "throw"} />
            <Slider label={t("gilli.power")} min={1} max={100} value={power} onChange={setPower} suffix="%" disabled={phase !== "throw"} />
            <button className="btn-primary w-full" onClick={doThrow} disabled={paused || phase !== "throw"}>{t("stapu.throw")}</button>
          </>
        )}
      </div>
    </div>
  );
}
