import { useNetwork } from "@/network/NetworkProvider";
import { useWallet } from "@/wallet/WalletProvider";
import { useRpcStatus } from "@/network/useRpcStatus";
import { useI18n } from "@/i18n";
import { RefreshCw } from "lucide-react";

/** Always-visible context strip: selected network, chain id, wallet chain (separate), live RPC measurements. */
export function NetworkStatus() {
  const { network, selected, generation } = useNetwork();
  const wallet = useWallet();
  const { t } = useI18n();
  const rpc = useRpcStatus(network, generation);

  if (!network) {
    return (
      <div className="notice-warn" role="status">
        <p className="font-semibold">{t("net.mainnet")}: {t("net.unavailable")}</p>
        <p className="muted mt-1">
          Mainnet browsing needs a verified configuration. Until it is added, no Mainnet data, balances or contracts are shown, and nothing falls back to Testnet.
        </p>
      </div>
    );
  }

  const mismatch = wallet.status === "connected" && wallet.walletChainId !== undefined && wallet.walletChainId !== network.chainId;
  const accent = selected === "testnet" ? "var(--test)" : "var(--main)";
  return (
    <div className="space-y-2">
      <div className="card flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-xs" style={{ borderColor: accent }}>
        <span className="font-bold" style={{ color: accent }}>{network.name}</span>
        <span className="tnum muted">{t("net.chainId")} {network.chainId}</span>
        <span className="tnum muted">
          {t("net.walletChain")}: {wallet.status === "connected" ? wallet.walletChainId ?? "?" : "not connected"}
        </span>
        <span className="tnum muted" aria-live="polite">
          {t("status.rpc")}:{" "}
          {rpc.best
            ? `${rpc.best.label} · ${rpc.best.latencyMs} ms · ${t("status.block")} ${rpc.best.block?.toString()}`
            : rpc.loading
              ? t("common.loading")
              : t("status.unmeasured")}
        </span>
        <button className="ml-auto muted" onClick={rpc.refresh} aria-label="Re-measure RPC" disabled={rpc.loading}>
          <RefreshCw size={14} className={rpc.loading ? "animate-spin" : ""} />
        </button>
      </div>
      {mismatch && (
        <div className="notice-warn flex flex-wrap items-center gap-2" role="alert">
          <span className="flex-1">{t("net.mismatch")}</span>
          <button className="btn-primary" disabled={wallet.switching} onClick={() => void wallet.switchTo(network)}>
            {wallet.switching ? t("net.switching") : t("net.switchWallet")}
          </button>
        </div>
      )}
    </div>
  );
}
