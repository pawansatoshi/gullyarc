import { useEffect, useRef, useState } from "react";

export function Slider(props: { label: string; min: number; max: number; value: number; onChange: (v: number) => void; suffix?: string; disabled?: boolean }) {
  const { label, min, max, value, onChange, suffix = "", disabled } = props;
  return (
    <label className="block text-sm">
      <span className="flex items-center justify-between">
        <span className="label">{label}</span>
        <span className="tnum font-bold">{value}{suffix}</span>
      </span>
      <input type="range" min={min} max={max} step={1} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full" aria-label={label} />
    </label>
  );
}

/**
 * A ping-pong meter (0..1000) driven by requestAnimationFrame. `ref.current` always holds the live
 * value, so a click reads the exact value shown at that instant. `speed` is full sweeps per second.
 */
export function useMeter(speed: number, running: boolean, start = 0): { ref: React.MutableRefObject<number>; value: number } {
  const ref = useRef(start);
  const [value, setValue] = useState(start);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    let dir = 1;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      let v = ref.current + dir * speed * 1000 * dt;
      if (v >= 1000) { v = 1000 - (v - 1000); dir = -1; }
      if (v <= 0) { v = -v; dir = 1; }
      ref.current = Math.max(0, Math.min(1000, v));
      setValue(Math.round(ref.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed, running]);
  return { ref, value };
}

export function MeterBar({ value, sweet, window: win, label }: { value: number; sweet: number; window: number; label: string }) {
  const lo = Math.max(0, sweet - win) / 10;
  const hi = Math.min(1000, sweet + win) / 10;
  return (
    <div role="img" aria-label={`${label}: ${Math.round(value / 10)} percent`} className="relative h-7 w-full overflow-hidden rounded-full" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
      <div className="absolute inset-y-0" style={{ left: `${lo}%`, width: `${hi - lo}%`, background: "rgba(24,121,78,.25)" }} />
      <div className="absolute inset-y-0" style={{ left: `${(sweet / 10) - 1}%`, width: "2%", background: "var(--test)" }} />
      <div className="absolute inset-y-0 w-1.5 rounded-full" style={{ left: `calc(${value / 10}% - 3px)`, background: "var(--primary)" }} />
    </div>
  );
}

/** Frame-clock hook: runs `cb(dtSeconds, now)` each animation frame while `active`. */
export function useRaf(cb: (dt: number, now: number) => void, active: boolean): void {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      ref.current(Math.min(0.1, (now - last) / 1000), now);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}
