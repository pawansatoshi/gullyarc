import { useCallback, useEffect, useRef, useState } from "react";
import { apiCall } from "./api";
import { useNetwork } from "@/network/NetworkProvider";

export interface ApiState<T> {
  data?: T;
  error?: string;
  status?: number;
  loading: boolean;
  reload: () => void;
}

/** Loads chain-scoped data; results that arrive after a network switch are dropped. */
export function useApiData<T>(path: string | null, query: Record<string, string | number | undefined> = {}, deps: unknown[] = []): ApiState<T> {
  const { network, generation } = useNetwork();
  const [state, setState] = useState<{ data?: T; error?: string; status?: number; loading: boolean }>({ loading: !!path });
  const gen = useRef(generation);
  gen.current = generation;
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(query);

  useEffect(() => {
    if (!path || !network) {
      setState({ loading: false });
      return;
    }
    const started = generation;
    const ctl = new AbortController();
    setState((s) => ({ data: undefined, error: undefined, loading: true, status: s.status }));
    void apiCall<T>(path, { chainId: network.chainId, query, signal: ctl.signal }).then((r) => {
      if (gen.current !== started || ctl.signal.aborted) return;
      setState(r.ok ? { data: r.data, loading: false } : { error: r.error, status: r.status, loading: false });
    });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, network, generation, key, tick, ...deps]);

  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload };
}
