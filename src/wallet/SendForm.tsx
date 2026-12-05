import { useEffect, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import type { NetworkConfig } from "@/config/types";
import { explorerTx } from "@/config/networks";
import { formatFeeUsdc, formatUsdc, isAddress, parseUsdc, gasTokenToUsdc } from "@/lib/money";
import { useI18n } from "@/i18n";
import { useWallet } from "./WalletProvider";
import { ChainGuardError, estimateTransferFee, sendUsdc, type FeeEstimate } from "./usdc";

type Phase = "form" | "review" | "signing" | "pending" | "done" | "failed";

/** Review-then-confirm USDC transfer. Always shows chain, token, recipient, amount, fee and tx type. */
export function SendForm({ network, balance, onSent }: { network: NetworkConfig; balance: bigint | undefined; onSent: () => void }) {
  const { t } = useI18n();
  const wallet = useWallet();
  const [to, setTo] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [fee, setFee] = useState<FeeEstimate>();
  const [feeError, setFeeError] = useState<string>();
  const [error, setError] = useState<string>();
  const [hash, setHash] = useState<string>();

  const flag = network.flags.usdcTransfer;
  const amount = parseUsdc(amountStr);
  const toValid = isAddress(to);
  const wrongChain = wallet.walletChainId !== network.chainId;
  const feeUsdc = fee ? gasTokenToUsdc(fee.feeNative) + 1n : 0n;
  const insufficient = amount !== null && balance !== undefined && fee !== undefined && amount + feeUsdc > balance;

  const toErr = to && !toValid ? t("wallet.invalidAddress") : undefined;
  const amtErr = amountStr && (amount === null || amount === 0n) ? t("wallet.invalidAmount") : undefined;

  // reset when network or account changes: never carry a half-built transfer across chains
  useEffect(() => {
    setPhase("form");
    setFee(undefined);
    setError(undefined);
    setHash(undefined);
  }, [network.chainId, wallet.account]);

  if (flag.state !== "live") {
    return <p className="notice-warn">{t("wallet.mainnetGated")} {flag.reason}</p>;
  }

  const review = async () => {
    if (!wallet.account || !toValid || amount === null || amount === 0n) return;
    setFeeError(undefined);
    setPhase("review");
    try {
      setFee(await estimateTransferFee(network, wallet.account, to, amount));
    } catch (e) {
      setFeeError(e instanceof Error ? e.message : "Could not estimate the fee");
    }
  };

  const confirm = async () => {
    if (!wallet.account || !wallet.provider || !fee || amount === null || !toValid) return;
    setPhase("signing");
    setError(undefined);
    let sentHash: string | undefined;
    try {
      const { hash: h, track } = await sendUsdc({ network, provider: wallet.provider, from: wallet.account, to, amount, fee });
      sentHash = h;
      setHash(h);
      setPhase("pending");
      onSent();
      const rec = await track;
      setPhase(rec.status === "confirmed" ? "done" : "failed");
      onSent();
    } catch (e) {
      const code = (e as { code?: number })?.code;
      if (code === 4001) {
        setPhase("review");
        setError("You cancelled the transaction in your wallet. Nothing was sent.");
      } else if (e instanceof ChainGuardError) {
        setPhase("review");
        setError(e.message);
      } else if (sentHash) {
        setPhase("pending");
        setError("Receipt tracking was interrupted. Check the explorer link before sending again.");
      } else {
        setPhase("review");
        setError(e instanceof Error ? e.message.split("\n")[0] : "Transaction failed");
      }
    }
  };

  const reset = () => {
    setPhase("form");
    setTo("");
    setAmountStr("");
    setFee(undefined);
    setHash(undefined);
    setError(undefined);
  };

  if (phase === "form") {
    return (
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void review(); }}>
        <label className="block">
          <span className="label">{t("wallet.recipient")}</span>
          <input className="input mt-1 font-mono text-sm" value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder="0x…" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!toErr} />
          {toErr && <span className="mt-1 block text-xs" style={{ color: "var(--danger)" }}>{toErr}</span>}
        </label>
        <label className="block">
          <span className="label">{t("wallet.amount")}</span>
          <input className="input tnum mt-1" inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value)} placeholder="0.00" aria-invalid={!!amtErr} />
          {amtErr && <span className="mt-1 block text-xs" style={{ color: "var(--danger)" }}>{amtErr}</span>}
          {balance !== undefined && (
            <button type="button" className="mt-1 text-xs underline muted" onClick={() => setAmountStr(formatUsdc(balance > 100_000n ? balance - 100_000n : 0n, 6).replace(/,/g, ""))}>
              Max (leaves a little for the fee)
            </button>
          )}
        </label>
        <button className="btn-primary w-full" type="submit" disabled={!toValid || !amount || amount === 0n || wrongChain || !wallet.account}>
          {t("wallet.review")}
        </button>
        {wrongChain && <p className="text-xs muted">{t("net.mismatch")}</p>}
      </form>
    );
  }

  return (
    <div className="space-y-3" aria-live="polite">
      <dl className="notice grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="muted">Network</dt><dd className="font-semibold">{network.name} ({network.chainId})</dd>
        <dt className="muted">Token</dt><dd>USDC (ERC-20 transfer)</dd>
        <dt className="muted">Type</dt><dd>Token transfer, you sign in your wallet</dd>
        <dt className="muted">To</dt><dd className="break-all font-mono text-xs">{to}</dd>
        <dt className="muted">Amount</dt><dd className="tnum font-semibold">{amount !== null ? formatUsdc(amount) : ""} USDC</dd>
        <dt className="muted">{t("wallet.fee")}</dt>
        <dd className="tnum">{fee ? `${formatFeeUsdc(fee.feeNative)} USDC` : feeError ?? t("common.loading")}</dd>
      </dl>
      {!network.isRealValue && <p className="text-xs muted">{network.valueLabel}</p>}
      {insufficient && phase === "review" && <p className="notice-bad">{t("wallet.insufficient")}</p>}
      {error && <p className="notice-warn" role="alert">{error}</p>}
      {feeError && <p className="notice-bad" role="alert">{feeError}</p>}

      {phase === "review" && (
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={reset}>{t("common.close")}</button>
          <button className="btn-primary flex-1" disabled={!fee || insufficient || wrongChain} onClick={() => void confirm()}>{t("wallet.confirm")}</button>
        </div>
      )}
      {phase === "signing" && <p className="flex items-center gap-2 text-sm"><Loader2 className="animate-spin" size={16} /> Waiting for your wallet signature…</p>}
      {(phase === "pending" || phase === "done" || phase === "failed") && hash && (
        <div className="space-y-2">
          <p className="text-sm font-semibold" role="status">
            {phase === "pending" ? <><Loader2 className="mr-1 inline animate-spin" size={14} />{t("tx.pending")}</> : phase === "done" ? t("tx.confirmed") : t("tx.failed")}
          </p>
          <a className="btn-soft w-full" href={explorerTx(network, hash)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{t("tx.explorer")}</a>
          {phase !== "pending" && <button className="btn-ghost w-full" onClick={reset}>New transfer</button>}
        </div>
      )}
    </div>
  );
}
