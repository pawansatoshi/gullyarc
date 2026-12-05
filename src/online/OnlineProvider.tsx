import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNetwork } from "@/network/NetworkProvider";
import { useWallet } from "@/wallet/WalletProvider";
import { apiCall, type ServerStatus } from "./api";

interface OnlineCtx {
  /** undefined while loading; "unreachable" if the API itself is missing or erroring. */
  status: ServerStatus | "unreachable" | undefined;
  /** address of the wallet session for the SELECTED chain only */
  sessionAddress: string | null;
  /** true only when the server marked this chain-specific session as the owner (still re-checked server-side on every admin call) */
  sessionAdmin: boolean;
  busy: boolean;
  error?: string;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refresh: () => void;
  /** Why ranked play is unavailable right now, or undefined if it is available. */
  rankedBlocker: string | undefined;
}

const Ctx = createContext<OnlineCtx | null>(null);

export function OnlineProvider({ children }: { children: ReactNode }) {
  const { network, generation } = useNetwork();
  const wallet = useWallet();
  const [status, setStatus] = useState<OnlineCtx["status"]>();
  const [sessionAddress, setSession] = useState<string | null>(null);
  const [sessionAdmin, setAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const gen = useRef(generation);
  gen.current = generation;

  const refresh = useCallback(() => {
    if (!network) {
      setStatus(undefined);
      setSession(null);
      return;
    }
    const started = generation;
    setStatus(undefined);
    setSession(null);
    setAdmin(false);
    void apiCall<ServerStatus>("status", { chainId: network.chainId }).then((r) => {
      if (gen.current !== started) return; // network switched meanwhile: drop stale result
      setStatus(r.ok ? r.data : "unreachable");
    });
    void apiCall<{ address: string | null; admin?: boolean }>("auth/me", { chainId: network.chainId }).then((r) => {
      if (gen.current !== started) return;
      setSession(r.ok ? r.data.address : null);
      setAdmin(r.ok ? !!r.data.admin : false);
    });
  }, [network, generation]);

  useEffect(() => refresh(), [refresh]);

  const signIn = useCallback(async () => {
    if (!network || !wallet.account || !wallet.provider) {
      setError("Connect a wallet first.");
      return false;
    }
    if (wallet.walletChainId !== network.chainId) {
      setError(`Switch your wallet to ${network.name} first.`);
      return false;
    }
    setBusy(true);
    setError(undefined);
    try {
      const n = await apiCall<{ nonce: string; message: string }>("auth/nonce", { method: "POST", chainId: network.chainId, body: { address: wallet.account } });
      if (!n.ok) throw new Error(n.error);
      const signature = (await wallet.provider.request({ method: "personal_sign", params: [n.data.message, wallet.account] })) as string;
      const v = await apiCall<{ address: string; admin?: boolean }>("auth/verify", { method: "POST", chainId: network.chainId, body: { address: wallet.account, nonce: n.data.nonce, signature } });
      if (!v.ok) throw new Error(v.error);
      setSession(v.data.address);
      setAdmin(!!v.data.admin);
      return true;
    } catch (e) {
      const code = (e as { code?: number })?.code;
      setError(code === 4001 ? "You declined the signature request. Nothing was sent." : e instanceof Error ? e.message : "Sign-in failed");
      return false;
    } finally {
      setBusy(false);
    }
  }, [network, wallet.account, wallet.provider, wallet.walletChainId]);

  const signOut = useCallback(async () => {
    if (!network) return;
    await apiCall("auth/logout", { method: "POST", chainId: network.chainId });
    setSession(null);
    setAdmin(false);
  }, [network]);

  const rankedBlocker = useMemo(() => {
    if (!network) return "This network is not configured.";
    if (status === undefined) return "Checking the online service…";
    if (status === "unreachable") return "The online service is not reachable on this deployment.";
    if (status.db !== "connected") return "Ranked play needs the database, which is not connected on this deployment yet.";
    if (status.auth !== "ready") return "Ranked play needs session signing to be configured by the owner.";
    if (status.maintenance) return "The owner has put the site in maintenance mode.";
    if (status.halted) return "Ranked play is paused by the owner.";
    if (network.flags.rankedPlay.state !== "live") return "Ranked play is not available on this network.";
    return undefined;
  }, [status, network]);

  const value = useMemo(() => ({ status, sessionAddress, sessionAdmin, busy, error, signIn, signOut, refresh, rankedBlocker }), [status, sessionAddress, sessionAdmin, busy, error, signIn, signOut, refresh, rankedBlocker]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOnline(): OnlineCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useOnline outside OnlineProvider");
  return c;
}
