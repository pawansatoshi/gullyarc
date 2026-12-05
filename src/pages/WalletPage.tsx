import { useState } from "react";
import qrcode from "qrcode-generator";
import { ArrowDownLeft, ArrowUpRight, Copy, Droplets, ExternalLink, RefreshCw } from "lucide-react";
import { useNetwork } from "@/network/NetworkProvider";
import { useWallet } from "@/wallet/WalletProvider";
import { useUsdcBalance, useHistory } from "@/wallet/hooks";
import { SendForm } from "@/wallet/SendForm";
import { useI18n } from "@/i18n";
import { formatUsdc, shortAddress } from "@/lib/money";
import { explorerAddress, explorerTx } from "@/config/networks";
import type { NetworkConfig } from "@/config/types";

function Qr({ value }: { value: string }) {
  const q = qrcode(0, "M");
  q.addData(value);
  q.make();
  return <div className="mx-auto w-44 rounded-xl bg-white p-2" role="img" aria-label="QR code of your address" dangerouslySetInnerHTML={{ __html: q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }) }} />;
}

function ConnectPanel() {
  const { t } = useI18n();
  const w = useWallet();
  return (
    <div className="card-pad space-y-2">
      <h2 className="display text-lg font-bold">{t("wallet.connect")}</h2>
      <p className="muted text-sm">{t("wallet.guestOk")}</p>
      {w.discovering && <p className="text-sm muted">{t("common.loading")}</p>}
      {!w.discovering && w.wallets.length === 0 && <p className="notice-warn text-sm">{t("wallet.none")}</p>}
      <ul className="space-y-2">
        {w.wallets.map((x) => (
          <li key={x.uuid}>
            <button className="btn-soft w-full !justify-start" disabled={w.status === "connecting"} onClick={() => void w.connect(x)}>
              {x.icon && <img src={x.icon} alt="" width={24} height={24} className="rounded" />}
              {x.name}
            </button>
          </li>
        ))}
      </ul>
      {w.error && <p className="notice-bad" role="alert">{w.error}</p>}
      <p className="text-xs muted">GullyArc never asks for your seed phrase or private key. Every transfer needs your own wallet signature.</p>
    </div>
  );
}

function History({ network, account }: { network: NetworkConfig; account: `0x${string}` }) {
  const { t } = useI18n();
  const h = useHistory(network, account);
  return (
    <div className="card-pad space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="display text-lg font-bold">{t("wallet.history")}</h2>
        <button className="btn-ghost !px-3" onClick={h.reload} aria-label={t("common.retry")} disabled={h.loading}><RefreshCw size={16} className={h.loading ? "animate-spin" : ""} /></button>
      </div>
      <p className="text-xs muted">{network.name} · {t("wallet.historyCoverage")}</p>
      {h.error && (
        <div className="notice-bad" role="alert">
          Explorer index unavailable: {h.error}. Showing only transfers sent from this app.
          <button className="underline ml-2" onClick={h.reload}>{t("common.retry")}</button>
        </div>
      )}
      {h.loading && h.records.length === 0 && <div className="space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12" />)}</div>}
      {!h.loading && !h.error && h.records.length === 0 && <p className="muted text-sm">{t("wallet.historyEmpty")}</p>}
      <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
        {h.records.map((r) => (
          <li key={r.key} className="flex items-center gap-3 py-2">
            <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: "var(--surface-2)" }} aria-hidden>
              {r.direction === "in" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{r.direction === "in" ? t("tx.in") : t("tx.out")} · <span className="tnum">{formatUsdc(r.amount)} USDC</span></p>
              <p className="truncate text-xs muted">
                {r.direction === "in" ? "from" : "to"} {shortAddress(r.counterparty)} · {r.timestamp ? new Date(r.timestamp).toLocaleString() : ""} · {r.status === "pending" ? t("tx.pending") : r.status === "failed" ? t("tx.failed") : t("tx.confirmed")}
                {r.source === "app" ? " · sent from GullyArc" : ""}
              </p>
            </div>
            <a href={explorerTx(network, r.hash)} target="_blank" rel="noopener noreferrer" aria-label={t("tx.explorer")} className="btn-ghost !px-3"><ExternalLink size={14} /></a>
          </li>
        ))}
      </ul>
      {h.hasMore && <button className="btn-soft w-full" onClick={h.more} disabled={h.loading}>{t("common.loadMore")}</button>}
    </div>
  );
}

export function WalletPage() {
  const { t } = useI18n();
  const { network, selected } = useNetwork();
  const w = useWallet();
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<"send" | "receive">("send");
  const bal = useUsdcBalance(network, w.account);

  if (!network) {
    return <p className="notice-warn">Wallet features on {selected === "mainnet" ? t("net.mainnet") : selected} need a verified network configuration, which is not present. No balance or history is shown.</p>;
  }
  if (w.status !== "connected" || !w.account) return <ConnectPanel />;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(w.account as string);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: address is visible for manual copy */
    }
  };

  return (
    <section className="space-y-3">
      <div className="card-pad space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="label">{network.name} · {network.valueLabel}</p>
          <button className="btn-ghost !min-h-[36px] !px-3 text-xs" onClick={w.disconnect}>{t("wallet.disconnect")}</button>
        </div>
        <div>
          <p className="muted text-xs">{t("wallet.balance")}</p>
          <p className="display tnum text-4xl font-bold" aria-live="polite">
            {bal.balance !== undefined ? formatUsdc(bal.balance) : bal.loading ? "…" : "—"} <span className="text-lg muted">USDC</span>
          </p>
          {bal.error && <p className="notice-bad mt-1 text-xs" role="alert">{bal.error} <button className="underline" onClick={bal.refresh}>{t("common.retry")}</button></p>}
          <p className="mt-1 text-xs muted">{t("wallet.balanceNote")}</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="tnum break-all font-mono">{w.account}</span>
          <button className="btn-ghost !min-h-[36px] !px-2" onClick={() => void copy()} aria-label={t("wallet.copy")}><Copy size={14} /></button>
          {copied && <span role="status">{t("wallet.copied")}</span>}
        </div>
        <p className="text-xs muted">{w.walletName} · wallet chain {w.walletChainId ?? "?"}</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn-ghost" href={explorerAddress(network, w.account)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{t("tx.explorer")}</a>
          <button className="btn-ghost" onClick={bal.refresh} disabled={bal.loading}><RefreshCw size={16} />{t("common.retry")}</button>
          {network.flags.faucet.state === "live" && network.faucetUrl && (
            <a className="btn-soft" href={network.faucetUrl} target="_blank" rel="noopener noreferrer"><Droplets size={16} />{t("wallet.faucet")}</a>
          )}
        </div>
        {bal.balance === 0n && network.flags.faucet.state === "live" && (
          <p className="notice-warn text-sm">Your balance is zero. Get free test USDC from the official faucet (choose Arc Testnet), then press refresh. Test USDC also pays gas.</p>
        )}
      </div>

      <div className="card-pad space-y-3">
        <div className="grid grid-cols-2 gap-2" role="tablist">
          <button role="tab" aria-selected={tab === "send"} className={tab === "send" ? "btn-primary" : "btn-soft"} onClick={() => setTab("send")}>{t("wallet.send")}</button>
          <button role="tab" aria-selected={tab === "receive"} className={tab === "receive" ? "btn-primary" : "btn-soft"} onClick={() => setTab("receive")}>{t("wallet.receive")}</button>
        </div>
        {tab === "send" ? (
          <SendForm network={network} balance={bal.balance} onSent={bal.refresh} />
        ) : (
          <div className="space-y-2 text-center">
            <Qr value={w.account} />
            <p className="break-all font-mono text-xs">{w.account}</p>
            <p className="text-xs muted">Only send USDC on {network.name} (chain {network.chainId}) to this address.</p>
          </div>
        )}
      </div>

      <History network={network} account={w.account} />
    </section>
  );
}
