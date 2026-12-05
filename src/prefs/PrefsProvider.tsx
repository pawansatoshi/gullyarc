import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/** Chain-neutral preferences. Safe to share across networks: they never touch competitive or financial data. */
export interface Prefs {
  theme: "light" | "dark";
  voice: boolean;
  sfx: boolean;
  music: boolean;
  volume: number; // 0..1
  speechRate: number; // 0.6..1.4
  reduceMotion: boolean;
  highContrast: boolean;
  largeText: boolean;
}

const KEY = "gullyarc:prefs";

function defaults(): Prefs {
  const prefersDark = typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { theme: prefersDark ? "dark" : "light", voice: false, sfx: true, music: false, volume: 0.7, speechRate: 0.95, reduceMotion: reduce, highContrast: false, largeText: false };
}

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...defaults(), ...(JSON.parse(raw) as Partial<Prefs>) };
  } catch {
    /* ignore */
  }
  return defaults();
}

interface Ctx {
  prefs: Prefs;
  set: <K extends keyof Prefs>(k: K, v: Prefs[K]) => void;
}
const C = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(load);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", prefs.theme === "dark");
    root.classList.toggle("reduce-motion", prefs.reduceMotion);
    root.classList.toggle("high-contrast", prefs.highContrast);
    root.classList.toggle("large-text", prefs.largeText);
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* ignore */
    }
  }, [prefs]);
  const value = useMemo<Ctx>(() => ({ prefs, set: (k, v) => setPrefs((p) => ({ ...p, [k]: v })) }), [prefs]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function usePrefs(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error("usePrefs outside PrefsProvider");
  return c;
}
