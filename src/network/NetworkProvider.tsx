import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { getNetwork } from "@/config/networks";
import type { NetworkConfig, NetworkKey } from "@/config/types";

const STORAGE_KEY = "gullyarc:network";

interface NetworkCtx {
  selected: NetworkKey;
  /** undefined when that network has no verified configuration (shown as unavailable). */
  network: NetworkConfig | undefined;
  /** Incremented on every switch; async work captures it and drops stale results. */
  generation: number;
  select: (key: NetworkKey) => void;
  isCurrent: (gen: number) => boolean;
}

const Ctx = createContext<NetworkCtx | null>(null);

function initial(): NetworkKey {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === "mainnet") return "mainnet"; // browsing is allowed even while Mainnet is unconfigured (shows "unavailable")
  } catch {
    /* storage unavailable */
  }
  return "testnet"; // new visitors always start on Testnet
}

export function NetworkProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<NetworkKey>(initial);
  const [generation, setGeneration] = useState(0);
  const genRef = useRef(0);

  const select = useCallback((key: NetworkKey) => {
    setSelected((prev) => {
      if (prev === key) return prev;
      genRef.current += 1;
      setGeneration(genRef.current);
      try {
        localStorage.setItem(STORAGE_KEY, key);
      } catch {
        /* ignore */
      }
      return key;
    });
  }, []);

  const value = useMemo<NetworkCtx>(
    () => ({
      selected,
      network: getNetwork(selected),
      generation,
      select,
      isCurrent: (gen: number) => gen === genRef.current,
    }),
    [selected, generation, select],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNetwork(): NetworkCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useNetwork outside NetworkProvider");
  return c;
}
