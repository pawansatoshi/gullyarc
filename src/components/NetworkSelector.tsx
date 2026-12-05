import { useState } from "react";
import { useNetwork } from "@/network/NetworkProvider";
import { useWallet } from "@/wallet/WalletProvider";
import { useI18n } from "@/i18n";
import { getNetwork } from "@/config/networks";
import type { NetworkKey } from "@/config/types";

/**
 * Permanent LEFT = Testnet (green), RIGHT = Mainnet (blue) selector.
 * Color is never the only signal: each side carries a text label and a value label.
 * Switching bumps the generation (locks writes, invalidates in-flight work), then asks the wallet
 * to switch/add the chain through the wallet's own prompt. No silent switching.
 */
export function NetworkSelector() {
  const { selected, select } = useNetwork();
  const wallet = useWallet();
  const { t } = useI18n();
  const [note, setNote] = useState<string>();

  const choose = async (key: NetworkKey) => {
    setNote(undefined);
    select(key);
    const target = getNetwork(key);
    if (target && wallet.status === "connected" && wallet.walletChainId !== target.chainId) {
      const r = await wallet.switchTo(target);
      if (!r.ok) setNote(r.reason === "rejected" ? t("net.rejected") : `${r.message} ${t("net.manual")}`);
    }
  };

  const base = "flex min-h-[44px] flex-1 flex-col items-center justify-center rounded-xl px-3 py-1 text-center transition";
  return (
    <div className="w-full">
      <div role="radiogroup" aria-label={t("net.selected")} className="flex gap-1 rounded-2xl p-1" style={{ background: "var(--surface-2)", border: "1px solid var(--line)" }}>
        <button
          role="radio"
          aria-checked={selected === "testnet"}
          onClick={() => void choose("testnet")}
          disabled={wallet.switching}
          className={base}
          style={selected === "testnet" ? { background: "var(--test)", color: "#fff" } : { color: "var(--ink)" }}
        >
          <span className="text-sm font-bold tracking-wide">{t("net.testnet")}</span>
          <span className="text-[10px] font-semibold opacity-90">{t("net.testValue")}</span>
        </button>
        <button
          role="radio"
          aria-checked={selected === "mainnet"}
          onClick={() => void choose("mainnet")}
          disabled={wallet.switching}
          className={base}
          style={selected === "mainnet" ? { background: "var(--main)", color: "#fff" } : { color: "var(--ink)" }}
        >
          <span className="text-sm font-bold tracking-wide">{t("net.mainnet")}</span>
          <span className="text-[10px] font-semibold opacity-90">{t("net.realValue")}</span>
        </button>
      </div>
      {wallet.switching && <p className="mt-1 text-xs muted" role="status">{t("net.switching")}</p>}
      {note && <p className="notice-warn mt-1" role="alert">{note}</p>}
    </div>
  );
}
