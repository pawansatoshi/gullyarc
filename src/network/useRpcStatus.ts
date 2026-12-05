import { useCallback, useEffect, useRef, useState } from "react";
import type { NetworkConfig } from "@/config/types";
import { getPool, type ProbeResult } from "@/chain/rpcPool";

export interface RpcStatus {
  loading: boolean;
  probes: ProbeResult[];
  best?: ProbeResult;
  refresh: () => void;
}

/** Measures the selected chain's RPC endpoints. Conservative polling: once on mount/switch, then every 60s while visible. */
export function useRpcStatus(network: NetworkConfig | undefined, generation: number): RpcStatus {
  const [probes, setProbes] = useState<ProbeResult[]>([]);
  const [loading, setLoading] = useState(false);
  const genRef = useRef(generation);
  genRef.current = generation;

  const run = useCallback(() => {
    if (!network) {
      setProbes([]);
      return;
    }
    const started = generation;
    setLoading(true);
    getPool(network)
      .probeAll()
      .then((r) => {
        if (genRef.current === started) setProbes(r); // drop stale responses after a network switch
      })
      .finally(() => {
        if (genRef.current === started) setLoading(false);
      });
  }, [network, generation]);

  useEffect(() => {
    setProbes([]);
    run();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, 60_000);
    return () => clearInterval(id);
  }, [run]);

  const best = probes.filter((p) => p.ok).sort((a, b) => (a.latencyMs ?? 1e9) - (b.latencyMs ?? 1e9))[0];
  return { loading, probes, best, refresh: run };
}
