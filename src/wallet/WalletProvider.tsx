import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { NetworkConfig } from "@/config/types";
import { discoverWallets, readWalletChainId, switchWalletChain, type DiscoveredWallet, type Eip1193Provider, type SwitchResult } from "./eip1193";

const LAST_WALLET = "gullyarc:wallet:rdns";

export type WalletStatus = "idle" | "connecting" | "connected" | "error";

interface WalletCtx {
  wallets: DiscoveredWallet[];
  discovering: boolean;
  status: WalletStatus;
  error?: string;
  account?: `0x${string}`;
  /** The wallet's ACTUAL chain id, shown separately from the selected network. */
  walletChainId?: number;
  walletName?: string;
  provider?: Eip1193Provider;
  switching: boolean;
  connect: (w: DiscoveredWallet) => Promise<void>;
  disconnect: () => void;
  /** Ask the wallet to switch (or add then switch) to the network. Never silent. */
  switchTo: (n: NetworkConfig) => Promise<SwitchResult>;
  /** Re-read chain + account straight from the wallet (used immediately before every write). */
  revalidate: () => Promise<{ chainId: number; account?: `0x${string}` }>;
}

const Ctx = createContext<WalletCtx | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<DiscoveredWallet[]>([]);
  const [discovering, setDiscovering] = useState(true);
  const [status, setStatus] = useState<WalletStatus>("idle");
  const [error, setError] = useState<string>();
  const [account, setAccount] = useState<`0x${string}`>();
  const [walletChainId, setWalletChainId] = useState<number>();
  const [active, setActive] = useState<DiscoveredWallet>();
  const [switching, setSwitching] = useState(false);
  const switchLock = useRef(false);

  // discovery + silent reconnect (eth_accounts never prompts)
  useEffect(() => {
    let cancelled = false;
    void discoverWallets().then(async (list) => {
      if (cancelled) return;
      setWallets(list);
      setDiscovering(false);
      const last = localStorage.getItem(LAST_WALLET);
      const w = list.find((x) => x.rdns === last);
      if (!w) return;
      try {
        const accts = (await w.provider.request({ method: "eth_accounts" })) as string[];
        if (accts[0] && !cancelled) {
          setActive(w);
          setAccount(accts[0] as `0x${string}`);
          setWalletChainId(await readWalletChainId(w.provider));
          setStatus("connected");
        }
      } catch {
        /* stay disconnected */
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // EIP-1193 events
  useEffect(() => {
    const p = active?.provider;
    if (!p?.on) return;
    const onChain = (id: string) => setWalletChainId(parseInt(id, 16));
    const onAccounts = (a: string[]) => {
      if (!a.length) {
        setAccount(undefined);
        setStatus("idle");
        setActive(undefined);
        localStorage.removeItem(LAST_WALLET);
      } else setAccount(a[0] as `0x${string}`);
    };
    p.on("chainChanged", onChain as never);
    p.on("accountsChanged", onAccounts as never);
    return () => {
      p.removeListener?.("chainChanged", onChain as never);
      p.removeListener?.("accountsChanged", onAccounts as never);
    };
  }, [active]);

  const connect = useCallback(async (w: DiscoveredWallet) => {
    setStatus("connecting");
    setError(undefined);
    try {
      const accts = (await w.provider.request({ method: "eth_requestAccounts" })) as string[];
      if (!accts[0]) throw new Error("No account returned by wallet");
      setActive(w);
      setAccount(accts[0] as `0x${string}`);
      setWalletChainId(await readWalletChainId(w.provider));
      setStatus("connected");
      localStorage.setItem(LAST_WALLET, w.rdns);
    } catch (e) {
      const c = (e as { code?: number })?.code;
      setStatus("error");
      setError(c === 4001 ? "Connection request was declined." : e instanceof Error ? e.message : "Could not connect");
    }
  }, []);

  const disconnect = useCallback(() => {
    setActive(undefined);
    setAccount(undefined);
    setWalletChainId(undefined);
    setStatus("idle");
    localStorage.removeItem(LAST_WALLET);
  }, []);

  const switchTo = useCallback(
    async (n: NetworkConfig): Promise<SwitchResult> => {
      const p = active?.provider;
      if (!p) return { ok: false, reason: "failed", message: "No wallet connected." };
      if (switchLock.current) return { ok: false, reason: "failed", message: "A network switch is already in progress." };
      switchLock.current = true;
      setSwitching(true);
      try {
        const r = await switchWalletChain(p, n);
        setWalletChainId(await readWalletChainId(p));
        return r;
      } finally {
        switchLock.current = false;
        setSwitching(false);
      }
    },
    [active],
  );

  const revalidate = useCallback(async () => {
    const p = active?.provider;
    if (!p) throw new Error("No wallet connected");
    const [chainId, accts] = await Promise.all([
      readWalletChainId(p),
      p.request({ method: "eth_accounts" }) as Promise<string[]>,
    ]);
    setWalletChainId(chainId);
    return { chainId, account: accts[0] as `0x${string}` | undefined };
  }, [active]);

  const value = useMemo<WalletCtx>(
    () => ({
      wallets, discovering, status, error, account, walletChainId,
      walletName: active?.name, provider: active?.provider, switching,
      connect, disconnect, switchTo, revalidate,
    }),
    [wallets, discovering, status, error, account, walletChainId, active, switching, connect, disconnect, switchTo, revalidate],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWallet outside WalletProvider");
  return c;
}
