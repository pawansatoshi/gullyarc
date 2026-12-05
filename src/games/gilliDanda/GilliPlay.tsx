import { useRef, useState } from "react";
import { GILLI_ROUNDS, METER_SPEED, SWEET_SPOT, TIMING_WINDOW, roundSetup, simulateStrike, type GilliInput, type GilliRoundResult } from "./engine";
import type { PlayProps } from "../ui/GameFrame";
import { MeterBar, Slider, useMeter, useRaf } from "../ui/controls";
import { DAY, NIGHT, drawGround, drawHut, drawSky, drawTree, drawWindFlag, isDark, setupCanvas, text } from "../ui/scene";
import { useI18n } from "@/i18n";

const SCALE = 13; // px per metre baseline (scaled to canvas width below)

export function GilliPlay({ seed, difficulty, paused, onFinish, say, sfx }: PlayProps) {
  const { t } = useI18n();
  const [round, setRound] = useState(0);
  const [power, setPower] = useState(75);
  const [angle, setAngle] = useState(45);
  const [inputs, setInputs] = useState<GilliInput[]>([]);
  const [last, setLast] = useState<GilliRoundResult | null>(null);
  const [total, setTotal] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null);
  const anim = useRef<{ res: GilliRoundResult; t0: number } | null>(null);
  const setup = roundSetup(seed, Math.min(round, GILLI_ROUNDS - 1), difficulty);
  const flying = anim.current !== null && last !== null;
  const [, force] = useState(0);
  const meter = useMeter(METER_SPEED[difficulty], !paused && !flying && round < GILLI_ROUNDS);

  const strike = () => {
    if (paused || anim.current || round >= GILLI_ROUNDS) return;
    const input: GilliInput = { timing: Math.round(meter.ref.current), power, angle };
    const res = simulateStrike(setup, input, difficulty);
    anim.current = { res, t0: performance.now() };
    setLast(res);
    sfx(res.quality > 0 ? "release" : "lose");
    const next = [...inputs, input];
    setInputs(next);
    setTotal((s) => s + res.points);
    say(res.quality === 0 ? t("gilli.whiff") : `${res.distance.toFixed(1)} m, +${res.points}`);
    setTimeout(() => {
      anim.current = null;
      if (res.inZone) sfx("out");
      if (round + 1 >= GILLI_ROUNDS) onFinish({ inputs: next });
      else {
        setRound((r) => r + 1);
        say(t("gilli.aim"));
      }
      force((n) => n + 1);
    }, 1900);
  };

  useRaf(() => {
    const el = cv.current;
    if (!el) return;
    const c = setupCanvas(el, 0.58);
    if (!c) return;
    const { g, w, h } = c;
    const p = isDark() ? NIGHT : DAY;
    const horizon = h * 0.55;
    drawSky(g, w, horizon, p);
    drawGround(g, w, h, horizon, p);
    drawHut(g, w * 0.86, horizon + 4, 26, p);
    drawTree(g, w * 0.12, horizon + 6, 54, p);
    const px = 36;
    const base = h * 0.78;
    const sc = (w - 80) / 46 || SCALE; // 46 m field
    // distance ticks
    for (let m = 10; m <= 40; m += 10) {
      g.fillStyle = "rgba(0,0,0,.25)";
      g.fillRect(px + m * sc, base + 4, 2, 10);
      text(g, `${m}m`, px + m * sc, base + 28, 11, "#3b2a1a", "center");
    }
    // target zone
    g.fillStyle = "rgba(245,158,11,.35)";
    g.fillRect(px + (setup.target - setup.zone) * sc, base - 2, setup.zone * 2 * sc, 8);
    text(g, "★", px + setup.target * sc, base - 8, 16, "#b4532f", "center");
    drawWindFlag(g, w * 0.5, horizon + 8, setup.wind / 1.8);
    // player and danda
    g.fillStyle = "#2b3a67"; g.fillRect(px - 8, base - 30, 12, 28);
    g.fillStyle = "#e6b88a"; g.beginPath(); g.arc(px - 2, base - 38, 7, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#7a4a22"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(px + 4, base - 22); g.lineTo(px + 28, base - 4); g.stroke();
    // gilli
    let gx = px + 30;
    let gy = base - 6;
    const a = anim.current;
    if (a) {
      const el2 = (performance.now() - a.t0) / 1000;
      const idx = Math.min(a.res.path.length - 1, Math.floor((el2 / 1.5) * (a.res.path.length - 1)));
      const [mx, my] = a.res.path[idx];
      gx = px + mx * sc;
      gy = base - 6 - my * sc;
    } else if (last && !anim.current) {
      gx = px + last.distance * sc;
    }
    g.save();
    g.translate(gx, gy);
    g.rotate(a ? ((performance.now() - a.t0) / 90) % (Math.PI * 2) : 0);
    g.fillStyle = "#c9894f";
    g.beginPath(); g.moveTo(-11, 0); g.lineTo(-4, -3); g.lineTo(4, -3); g.lineTo(11, 0); g.lineTo(4, 3); g.lineTo(-4, 3); g.closePath(); g.fill();
    g.restore();
    text(g, `${t("kanche.score")} ${total}`, 10, 18, 14, "#1b2a24");
    text(g, `${round + 1 > GILLI_ROUNDS ? GILLI_ROUNDS : round + 1}/${GILLI_ROUNDS}`, w - 10, 18, 14, "#1b2a24", "right");
  }, true);

  return (
    <div className="space-y-2">
      <canvas ref={cv} className="w-full rounded-2xl" role="img" aria-label={`${t("gilli.name")}. ${t("gilli.aim")}`} style={{ border: "1px solid var(--line)" }} />
      <div className="card-pad space-y-2">
        <MeterBar value={meter.value} sweet={SWEET_SPOT} window={TIMING_WINDOW[difficulty]} label={t("gilli.meter")} />
        <Slider label={t("gilli.power")} min={1} max={100} value={power} onChange={setPower} suffix="%" disabled={flying} />
        <Slider label={t("gilli.angle")} min={10} max={80} value={angle} onChange={setAngle} suffix="°" disabled={flying} />
        <button className="btn-primary w-full" onClick={strike} disabled={paused || flying || round >= GILLI_ROUNDS}>{t("gilli.strike")}</button>
        <p className="text-xs muted">{t("gilli.aim")} {last && !flying ? `· ${last.distance.toFixed(1)} m` : ""}</p>
      </div>
    </div>
  );
}
