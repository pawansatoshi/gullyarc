import { useState } from "react";
import { ExternalLink, Gift } from "lucide-react";
import { useNetwork } from "@/network/NetworkProvider";
import { useOnline } from "@/online/OnlineProvider";
import { useWallet } from "@/wallet/WalletProvider";
import { useApiData } from "@/online/useApiData";
import { apiCall } from "@/online/api";
import { Empty, ErrorBox, Loading, OnlineGate, SignInPrompt, shortAddr } from "@/components/Common";
import { claimReward } from "@/wallet/vaultActions";
import { formatUsdc } from "@/lib/money";
import { useI18n } from "@/i18n";

interface Reward { campaignId: string; title: string; rank: number; amount: string; nonce: string; expiry: string; status: string; claimTx: string | null; claimDeadline: string; signature: string | null }
interface Transparency {
  contracts: { vault: string | null; registry: string | null };
  roles: { owner: string; rewardSigner: string };
  vault: { usdcBalance: string; totalReserved: string; available: string; paused: boolean; treasury: string } | null;
  vaultError?: string;
  campaigns: Array<{ id: string; title: string; budget: string; status: string; claim_deadline: string; claimed: string; allocated: string; claimable: string }>;
}

export function RewardsPage() {
  const { t } = useI18n();
  const { network } = useNetwork();
  const online = useOnline();
  return (
    <section className="space-y-3">
      <div>
        <h1 className="display text-2xl font-bold">{t("nav.rewards")}</h1>
        <p className="muted text-sm">{t("rewards.intro")}</p>
      </div>
      <p className="notice text-sm">{network?.isRealValue ? t("rewards.realWarn") : t("rewards.testWarn")}</p>
      <OnlineGate>
        {!online.sessionAddress ? <SignInPrompt /> : <MyRewards />}
        <TransparencyPanel />
      </OnlineGate>
      <div className="card-pad space-y-1 text-sm">
        <h2 className="label">{t("rewards.types")}</h2>
        <p className="muted">{t("rewards.typesBody")}</p>
      </div>
    </section>
  );
}

function MyRewards() {
  const { t } = useI18n();
  const { network } = useNetwork();
  const wallet = useWallet();
  const list = useApiData<{ rewards: Reward[] }>("rewards");
  const [busy, setBusy] = useState<string>();
  const [msg, setMsg] = useState<string>();

  const claim = async (r: Reward) => {
    if (!network || !wallet.provider || !wallet.account || !r.signature) return;
    setBusy(r.campaignId);
    setMsg(undefined);
    try {
      const { hash, track } = await claimReward(network, wallet.provider, wallet.account, { campaignId: r.campaignId as `0x${string}`, amount: BigInt(r.amount), nonce: BigInt(r.nonce), expiry: BigInt(r.expiry), signature: r.signature as `0x${string}` });
      setMsg(`${t("wallet.pending")} ${hash.slice(0, 12)}…`);
      const rec = await track;
      if (rec.status === "confirmed") {
        const res = await apiCall("rewards/claimed", { method: "POST", chainId: network.chainId, body: { campaignId: r.campaignId, txHash: hash } });
        setMsg(res.ok ? t("rewards.claimedOk") : res.error);
      } else setMsg(t("wallet.failed"));
      list.reload();
    } catch (e) {
      const code = (e as { code?: number }).code;
      setMsg(code === 4001 ? t("wallet.declined") : e instanceof Error ? e.message.split("\n")[0] : "Claim failed");
    } finally {
      setBusy(undefined);
    }
  };

  if (list.loading) return <Loading />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  const rows = list.data?.rewards ?? [];
  if (rows.length === 0) return <Empty>{t("rewards.none")}</Empty>;
  const wrong = !!network && wallet.walletChainId !== network.chainId;
  return (
    <div className="space-y-2">
      <h2 className="label">{t("rewards.mine")}</h2>
      {rows.map((r) => (
        <div key={r.campaignId} className="card-pad space-y-1 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-bold">{r.title} · #{r.rank}</span>
            <span className="chip">{r.status}</span>
          </div>
          <p className="tnum">{formatUsdc(BigInt(r.amount))} USDC {network && !network.isRealValue ? `(${t("net.testValue")})` : ""}</p>
          <p className="text-xs muted">{t("rewards.deadline")}: {new Date(r.claimDeadline).toLocaleString()}</p>
          {r.status === "claimable" && (
            <>
              <button className="btn-primary w-full" disabled={busy === r.campaignId || !wallet.account || wrong} onClick={() => void claim(r)}><Gift size={16} />{t("rewards.claim")}</button>
              {(!wallet.account || wrong) && <p className="text-xs muted">{t("rewards.connectToClaim")}</p>}
            </>
          )}
          {r.status === "pending-signature" && <p className="text-xs muted">{t("rewards.pendingSig")}</p>}
          {r.claimTx && network && <a className="inline-flex items-center gap-1 text-xs underline" href={`${network.explorer}/tx/${r.claimTx}`} target="_blank" rel="noopener noreferrer">{t("wallet.explorer")} <ExternalLink size={12} /></a>}
        </div>
      ))}
      {msg && <p className="notice text-sm" role="status">{msg}</p>}
    </div>
  );
}

function TransparencyPanel() {
  const { t } = useI18n();
  const { network } = useNetwork();
  const r = useApiData<Transparency>("transparency");
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorBox message={r.error} onRetry={r.reload} />;
  if (!r.data || !network) return null;
  const d = r.data;
  const link = (a: string | null) => (a ? <a className="underline" href={`${network.explorer}/address/${a}`} target="_blank" rel="noopener noreferrer">{shortAddr(a)}</a> : <span className="muted">{t("rewards.notDeployed")}</span>);
  return (
    <div className="card-pad space-y-2 text-sm">
      <h2 className="label">{t("rewards.transparency")}</h2>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
        <dt className="muted">{t("rewards.vault")}</dt><dd>{link(d.contracts.vault)}</dd>
        <dt className="muted">{t("rewards.registry")}</dt><dd>{link(d.contracts.registry)}</dd>
        <dt className="muted">{t("rewards.owner")}</dt><dd>{link(d.roles.owner)}</dd>
        <dt className="muted">{t("rewards.signer")}</dt><dd>{link(d.roles.rewardSigner)}</dd>
        {d.vault && (
          <>
            <dt className="muted">{t("rewards.balance")}</dt><dd className="tnum">{formatUsdc(BigInt(d.vault.usdcBalance))} USDC</dd>
            <dt className="muted">{t("rewards.reserved")}</dt><dd className="tnum">{formatUsdc(BigInt(d.vault.totalReserved))} USDC</dd>
            <dt className="muted">{t("rewards.available")}</dt><dd className="tnum">{formatUsdc(BigInt(d.vault.available))} USDC</dd>
            <dt className="muted">{t("rewards.paused")}</dt><dd>{d.vault.paused ? t("common.yes") : t("common.no")}</dd>
          </>
        )}
      </dl>
      {d.vaultError && <p style={{ color: "var(--danger)" }}>{d.vaultError}</p>}
      <h3 className="label">{t("rewards.campaigns")}</h3>
      {d.campaigns.length === 0 ? <p className="muted">{t("rewards.noCampaigns")}</p> : (
        <ul className="space-y-1">
          {d.campaigns.map((c) => (
            <li key={c.id} className="notice text-xs">
              <b>{c.title}</b> · {c.status} · {t("rewards.budget")} {formatUsdc(BigInt(c.budget))} · {t("rewards.allocated")} {formatUsdc(BigInt(c.allocated))} · {t("rewards.claimed")} {formatUsdc(BigInt(c.claimed))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
