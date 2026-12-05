import { useEffect, useRef, useState } from "react";
import { COURT_H, COURT_W, MID, RAIDS, RAID_TICKS, TICKS_PER_SEC, simulateRaid, type KInput, type RaidResult, type Role } from "./engine";
import type { PlayProps } from "../ui/GameFrame";
import { useRaf } from "../ui/controls";
import { DAY, NIGHT, isDark, setupCanvas, text } from "../ui/scene";
import { useI18n } from "@/i18n";

type Phase = "choose" | "ready" | "raid" | "after";
const DEFEND_RAIDS = 3;

export function KabaddiPlay({ seed, difficulty, paused, mode, onFinish, say, sfx }: PlayProps) {
  const { t } = useI18n();
  const [role, setRole] = useState<Role>("raider");
  const [phase, setPhase] = useState<Phase>(mode === "practice" ? "choose" : "ready");
  const [raid, setRaid] = useState(0);
  const [score, setScore] = useState(0);
  const [outcome, setOutcome] = useState<RaidResult | null>(null);
  const all = useRef<KInput[][]>([]);
  const cur = useRef<{ inputs: KInput[]; t0: number; offset: number; pausedAt?: number; dir: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 } } | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const stick = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const total = role === "raider" ? RAIDS : DEFEND_RAIDS;

  const tickNow = () => {
    const c = cur.current;
    if (!c) return 0;
    return Math.min(RAID_TICKS, Math.floor(((performance.now() - c.t0 - c.offset) / 1000) * TICKS_PER_SEC));
  };

  const setDir = (dx: -1 | 0 | 1, dy: -1 | 0 | 1) => {
    const c = cur.current;
    if (!c || paused || phase !== "raid") return;
    if (c.dir.dx === dx && c.dir.dy === dy) return;
    c.dir = { dx, dy };
    c.inputs.push({ t: tickNow(), dx, dy });
  };
  const doTag = () => {
    const c = cur.current;
    if (!c || paused || phase !== "raid") return;
    c.inputs.push({ t: tickNow(), dx: c.dir.dx, dy: c.dir.dy, tag: true });
    sfx("click");
  };

  const begin = () => {
    cur.current = { inputs: [], t0: performance.now(), offset: 0, dir: { dx: 0, dy: 0 } };
    setPhase("raid");
    setOutcome(null);
    say(role === "raider" ? t("kabaddi.raidGo") : t("kabaddi.defendGo"));
  };

  useEffect(() => {
    const c = cur.current;
    if (!c) return;
    if (paused) c.pausedAt = performance.now();
    else if (c.pausedAt) {
      c.offset += performance.now() - c.pausedAt;
      c.pausedAt = undefined;
    }
  }, [paused]);

  useEffect(() => {
    const keys = new Set<string>();
    const apply = () => {
      const dx = (keys.has("ArrowRight") || keys.has("d") ? 1 : 0) - (keys.has("ArrowLeft") || keys.has("a") ? 1 : 0);
      const dy = (keys.has("ArrowDown") || keys.has("s") ? 1 : 0) - (keys.has("ArrowUp") || keys.has("w") ? 1 : 0);
      setDir(dx as -1 | 0 | 1, -dy as -1 | 0 | 1);
    };
    const down = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") { doTag(); e.preventDefault(); return; }
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(e.key)) { keys.add(e.key); apply(); e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { keys.delete(e.key); apply(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  });

  useRaf(() => {
    const c = cur.current;
    let frame: RaidResult["frames"][number] | undefined;
    let res: RaidResult | undefined;
    if (c && phase === "raid") {
      res = simulateRaid(role, difficulty, seed, raid, c.inputs);
      const tk = tickNow();
      frame = res.frames[Math.min(res.frames.length - 1, Math.floor(tk / 3))];
      if (!paused && tk >= res.ticks) {
        frame = res.frames[res.frames.length - 1];
        all.current.push(c.inputs);
        cur.current = null;
        setPhase("after");
        setOutcome(res);
        const pts = role === "raider" ? res.raiderPoints * 100 + (res.safe ? 50 + Math.round(((RAID_TICKS - res.ticks) / TICKS_PER_SEC) * 2) : 0) : res.defenderPoints * 100;
        setScore((s) => s + pts);
        sfx(res.safe || res.caught ? "out" : "lose");
        say(role === "raider" ? (res.safe ? `${t("kabaddi.safe")} +${res.tags}` : res.caught ? t("kabaddi.caught") : t("kabaddi.noRaid")) : res.caught ? t("kabaddi.tackled") : t("kabaddi.escaped"));
        setTimeout(() => {
          if (raid + 1 >= total) onFinish({ inputs: role === "raider" ? all.current : [] });
          else {
            setRaid((r) => r + 1);
            setPhase("ready");
          }
        }, 1500);
      }
    }
    const el = cv.current;
    if (!el) return;
    const cc = setupCanvas(el, 0.55);
    if (!cc) return;
    const { g, w, h } = cc;
    const p = isDark() ? NIGHT : DAY;
    const sx = w / COURT_W;
    const sy = h / COURT_H;
    g.fillStyle = p.groundDark; g.fillRect(0, 0, w, h);
    g.fillStyle = p.ground; g.fillRect(8, 8, w - 16, h - 16);
    g.strokeStyle = "#fffbe8"; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16);
    g.beginPath(); g.moveTo(MID * sx, 8); g.lineTo(MID * sx, h - 8); g.stroke();
    g.setLineDash([6, 6]); g.beginPath(); g.moveTo((MID + 3.5) * sx, 8); g.lineTo((MID + 3.5) * sx, h - 8); g.stroke(); g.setLineDash([]);
    text(g, t("kabaddi.yourHalf"), 14, 28, 12, "#3b2a1a");
    text(g, t("kabaddi.theirHalf"), w - 14, 28, 12, "#3b2a1a", "right");
    const f = frame ?? (res ? res.frames[0] : undefined);
    const raider = f?.raider ?? { x: MID - 1, y: COURT_H / 2 };
    const defs = f?.defenders ?? [{ x: 13.2, y: 2, out: false }, { x: 15, y: 4, out: false }, { x: 15, y: 6, out: false }, { x: 13.2, y: 8, out: false }];
    defs.forEach((d, i) => {
      g.fillStyle = d.out ? "rgba(120,120,120,.5)" : "#2b3a67";
      g.beginPath(); g.arc(d.x * sx, d.y * sy, 13, 0, Math.PI * 2); g.fill();
      if (role === "defender" && i === 0) { g.strokeStyle = "#f59e0b"; g.lineWidth = 3; g.stroke(); }
    });
    g.fillStyle = role === "raider" ? "#b4532f" : "#c43b6b";
    g.beginPath(); g.arc(raider.x * sx, raider.y * sy, 13, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(raider.x * sx - 4, raider.y * sy - 4, 3, 0, Math.PI * 2); g.fill();
    const tk = c ? tickNow() : 0;
    const left = Math.max(0, (RAID_TICKS - tk) / TICKS_PER_SEC);
    text(g, `${t("kanche.score")} ${score}`, w / 2, h - 14, 13, "#1b2a24", "center");
    text(g, `${left.toFixed(0)}s  ·  ${raid + 1}/${total}`, w / 2, 28, 13, "#1b2a24", "center");
    if (stick.current) {
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 3;
      g.beginPath(); g.arc(stick.current.ox, stick.current.oy, 30, 0, Math.PI * 2); g.stroke();
    }
  }, true);

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    stick.current = { id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top };
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - r.left - s.ox;
    const dy = e.clientY - r.top - s.oy;
    const th = 14;
    setDir(Math.abs(dx) > th ? (Math.sign(dx) as -1 | 1) : 0, Math.abs(dy) > th ? (Math.sign(-dy) as -1 | 1) : 0);
  };
  const onUp = () => {
    stick.current = null;
    setDir(0, 0);
  };

  return (
    <div className="space-y-2">
      <canvas
        ref={cv}
        className="w-full touch-none rounded-2xl"
        role="application"
        aria-label={`${t("kabaddi.name")}. ${t("kabaddi.controls")}`}
        style={{ border: "1px solid var(--line)" }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />
      <div className="card-pad space-y-2">
        {phase === "choose" && (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-primary" onClick={() => { setRole("raider"); setPhase("ready"); }}>{t("kabaddi.roleRaid")}</button>
            <button className="btn-soft" onClick={() => { setRole("defender"); setPhase("ready"); }}>{t("kabaddi.roleDefend")}</button>
          </div>
        )}
        {phase === "ready" && <button className="btn-primary w-full" onClick={begin} disabled={paused}>{role === "raider" ? t("kabaddi.startRaid") : t("kabaddi.startDefend")} ({raid + 1}/{total})</button>}
        {phase === "raid" && (
          <div className="grid grid-cols-[1fr_auto] items-center gap-2">
            <p className="text-xs muted">{t("kabaddi.controls")}</p>
            <button className="btn-primary !min-h-[64px] !px-8 text-lg" onClick={doTag}>{role === "raider" ? t("kabaddi.tag") : t("kabaddi.grab")}</button>
          </div>
        )}
        {phase === "after" && outcome && <p className="text-center text-sm font-semibold">{role === "raider" ? (outcome.safe ? `${t("kabaddi.safe")} · ${outcome.tags} ${t("kabaddi.tags")}` : outcome.caught ? t("kabaddi.caught") : t("kabaddi.noRaid")) : outcome.caught ? t("kabaddi.tackled") : t("kabaddi.escaped")}</p>}
      </div>
    </div>
  );
}
