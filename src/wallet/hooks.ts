import { useCallback, useEffect, useRef, useState } from "react";
import type { NetworkConfig } from "@/config/types";
import { readUsdcBalance } from "./usdc";
import { fetchExplorerPage, loadAppTxs, mergeHistory, type TxRecord } from "@/history/history";

/** USDC balance for one chain + account. Responses from an older network/account are dropped. */
export function useUsdcBalance(network: NetworkConfig | undefined, account: `0x${string}` | undefined) {
  const [balance, setBalance] = useState<bigint>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const tokenRef = useRef(0);

  const refresh = useCallback(() => {
    if (!network || !account) {
      setBalance(undefined);
      return;
    }
    const token = ++tokenRef.current;
    setLoading(true);
    setError(undefined);
    readUsdcBalance(network, account)
      .then((b) => {
        if (tokenRef.current === token) setBalance(b);
      })
      .catch((e: unknown) => {
        if (tokenRef.current === token) setError(e instanceof Error ? e.message : "Balance read failed");
      })
      .finally(() => {
        if (tokenRef.current === token) setLoading(false);
      });
  }, [network, account]);

  useEffect(() => {
    setBalance(undefined); // clear financial UI state on network/account change
    refresh();
    return () => {
      tokenRef.current++;
    };
  }, [refresh]);

  return { balance, loading, error, refresh };
}

/** History for one chain + account: app-sent transactions merged with explorer-indexed USDC transfers. */
export function useHistory(network: NetworkConfig | undefined, account: `0x${string}` | undefined) {
  const [explorer, setExplorer] = useState<TxRecord[]>([]);
  const [app, setApp] = useState<TxRecord[]>([]);
  const [next, setNext] = useState<Record<string, string | number> | undefined>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const tokenRef = useRef(0);

  const loadPage = useCallback(
    (page?: Record<string, string | number>, append = false) => {
      if (!network || !account) return;
      const token = ++tokenRef.current;
      setLoading(true);
      setError(undefined);
      setApp(loadAppTxs(network.chainId, account));
      fetchExplorerPage(network, account, page)
        .then((p) => {
          if (tokenRef.current !== token) return;
          setExplorer((prev) => (append ? [...prev, ...p.records] : p.records));
          setNext(p.nextPage);
        })
        .catch((e: unknown) => {
          if (tokenRef.current === token) setError(e instanceof Error ? e.message : "History unavailable");
        })
        .finally(() => {
          if (tokenRef.current === token) setLoading(false);
        });
    },
    [network, account],
  );

  useEffect(() => {
    setExplorer([]);
    setApp([]);
    setNext(undefined);
    loadPage();
    return () => {
      tokenRef.current++;
    };
  }, [loadPage]);

  const reload = useCallback(() => loadPage(), [loadPage]);
  const more = useCallback(() => loadPage(next, true), [loadPage, next]);
  return { records: mergeHistory(app, explorer), loading, error, hasMore: !!next, reload, more };
}
