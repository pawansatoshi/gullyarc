import { useState } from "react";
import { useWallet } from "@/wallet/WalletProvider";
import { useApiData } from "@/online/useApiData";
import { apiCall } from "@/online/api";
import { ErrorBox, Loading, shortAddr } from "@/components/Common";
import { approveVault, signClaimTypedData, vaultWrite } from "@/wallet/vaultActions";
import { formatUsdc, parseUsdc } from "@/lib/money";
import type { NetworkConfig } from "@/config/types";

interface Camp { id: string; tournament_id: string | null; title: string; budget: string; status: string; claim_deadline: string; split: string[]; onchain_tx: string | null }
interface Pending { campaign_id: string; address: string; rank: number; amount: string; typedData: { domain: unknown; types: unknown; primaryType: string; message: unknown } }

/**
 * Owner-only reward operations. Every onchain step is an explicit wallet transaction signed by the
 * connected owner wallet. Nothing here can move funds without a wallet confirmation.
 */
export function AdminRewards({ network }: { network: NetworkConfig }) {
  const wallet = useWallet();
  const camps = useApiData<{ rows: Camp[] }>("admin/campaigns");
  const pending = useApiData<{ rows: Pending[] }>("admin/pending-signatures");
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState("10");
  const [form, setForm] = useState({ tournamentId: "", title: "", split: "4,3,2,1", deadlineDays: "14" });
  const say = (m: string) => setLog((l) => [m, ...l].slice(0, 8));
  const ready = wallet.provider && wallet.account && wallet.walletChainId === network.chainId;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const code = (e as { code?: number }).code;
      say(`${label}: ${code === 4001 ? "declined in wallet, nothing was sent" : e instanceof Error ? e.message.split("\n")[0] : "failed"}`);
    } finally {
      setBusy(false);
      camps.reload();
      pending.reload();
    }
  };
  const post = (path: string, body: Record<string, unknown>) => apiCall<unknown>(path, { method: "POST", chainId: network.chainId, body });

  const fund = () => run("Fund", async () => {
    const amt = parseUsdc(amount);
    if (amt === null || amt === 0n) throw new Error("Enter a valid USDC amount");
    const a = await approveVault(network, wallet.provider!, wallet.account!, amt);
    say(`Approve sent ${a.hash.slice(0, 12)}…`);
    await a.track;
    const f = await vaultWrite(network, wallet.provider!, wallet.account!, "fund", [amt]);
    say(`Fund sent ${f.hash.slice(0, 12)}…`);
    const rec = await f.track;
    say(rec.status === "confirmed" ? `Vault funded with ${formatUsdc(amt)} USDC` : "Funding failed");
  });

  const draft = () => run("Draft", async () => {
    const split = form.split.split(",").map((x) => parseUsdc(x.trim()));
    if (split.some((x) => x === null || x === 0n)) throw new Error("Prize list must be positive USDC amounts, comma separated");
    const r = await post("admin/campaigns", { tournamentId: form.tournamentId.trim(), title: form.title.trim(), split: split.map(String), claimDeadline: new Date(Date.now() + Number(form.deadlineDays) * 86400_000).toISOString() });
    say(r.ok ? "Campaign drafted offchain. Next: create it onchain from your wallet." : r.error);
  });

  const createOnchain = (c: Camp) => run("Create onchain", async () => {
    const t = await vaultWrite(network, wallet.provider!, wallet.account!, "createCampaign", [c.id, BigInt(c.budget), BigInt(Math.floor(new Date(c.claim_deadline).getTime() / 1000)), `0x${"00".repeat(32)}`]);
    say(`createCampaign sent ${t.hash.slice(0, 12)}…`);
    const rec = await t.track;
    if (rec.status !== "confirmed") throw new Error("createCampaign failed onchain (is the vault funded enough?)");
    const r = await post("admin/campaigns/activate", { campaignId: c.id, txHash: t.hash });
    say(r.ok ? "Campaign verified onchain and active." : r.error);
  });

  const allocate = (c: Camp) => run("Allocate", async () => {
    const r = await post("admin/campaigns/allocate", { campaignId: c.id });
    say(r.ok ? `Allocations created: ${(r.data as { allocations: number }).allocations}` : r.error);
  });

  const sign = (p: Pending) => run("Sign", async () => {
    const sig = await signClaimTypedData(network, wallet.provider!, wallet.account!, p.typedData);
    const r = await post("admin/allocations/sign", { campaignId: p.campaign_id, address: p.address, signature: sig });
    say(r.ok ? `Signed for ${shortAddr(p.address)}` : r.error);
  });

  const closeCamp = (c: Camp) => run("Close", async () => {
    const t = await vaultWrite(network, wallet.provider!, wallet.account!, "closeCampaign", [c.id]);
    say(`closeCampaign sent ${t.hash.slice(0, 12)}…`);
    await t.track;
  });

  const pause = (on: boolean) => run("Pause", async () => {
    const t = await vaultWrite(network, wallet.provider!, wallet.account!, on ? "pause" : "unpause", []);
    say(`${on ? "pause" : "unpause"} sent ${t.hash.slice(0, 12)}…`);
    const rec = await t.track;
    // an onchain pause is reported only after a confirmed receipt
    say(rec.status === "confirmed" ? `Vault ${on ? "PAUSED" : "UNPAUSED"} onchain (receipt confirmed).` : "Pause transaction failed.");
  });

  if (camps.loading) return <Loading />;
  if (camps.error) return <ErrorBox message={camps.error} onRetry={camps.reload} />;
  return (
    <div className="space-y-3 text-sm">
      {!ready && <p className="notice">Connect the wallet you want to sign with on {network.name}. Owner actions need the owner wallet; reward signatures need the reward signer wallet.</p>}
      <div className="card-pad space-y-2">
        <h3 className="label">Fund the vault (owner wallet)</h3>
        <div className="flex gap-2"><input className="field" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" aria-label="USDC amount" /><button className="btn-primary" disabled={!ready || busy} onClick={() => void fund()}>Approve + fund</button></div>
        <p className="text-xs muted">Uses your own Testnet USDC. Two wallet confirmations. Funds are only reserved when a campaign is created.</p>
      </div>
      <div className="card-pad space-y-2">
        <h3 className="label">New campaign for a finalized tournament</h3>
        <input className="field" placeholder="Tournament id" value={form.tournamentId} onChange={(e) => setForm({ ...form, tournamentId: e.target.value })} />
        <input className="field" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <input className="field" placeholder="Prizes in USDC, e.g. 4,3,2,1" value={form.split} onChange={(e) => setForm({ ...form, split: e.target.value })} />
        <input className="field" placeholder="Claim window (days)" value={form.deadlineDays} onChange={(e) => setForm({ ...form, deadlineDays: e.target.value })} inputMode="numeric" />
        <button className="btn-soft w-full" disabled={busy} onClick={() => void draft()}>Draft campaign</button>
      </div>
      {camps.data?.rows.map((c) => (
        <div key={c.id} className="card-pad space-y-1">
          <p className="font-bold">{c.title} <span className="chip">{c.status}</span></p>
          <p className="tnum text-xs muted">{formatUsdc(BigInt(c.budget))} USDC · {c.split.map((s) => formatUsdc(BigInt(s))).join(" / ")} · {shortAddr(c.id)}</p>
          <div className="flex flex-wrap gap-2">
            {c.status === "draft" && <button className="btn-primary" disabled={!ready || busy} onClick={() => void createOnchain(c)}>Create onchain</button>}
            {c.status === "active" && <button className="btn-soft" disabled={busy} onClick={() => void allocate(c)}>Allocate winners</button>}
            {c.status === "active" && <button className="btn-ghost" disabled={!ready || busy} onClick={() => void closeCamp(c)}>Close campaign</button>}
          </div>
        </div>
      ))}
      <div className="card-pad space-y-2">
        <h3 className="label">Winners awaiting signature ({pending.data?.rows.length ?? 0})</h3>
        <p className="text-xs muted">Review each winner, then sign with the REWARD SIGNER wallet. The server verifies the signer and never holds the key.</p>
        {pending.data?.rows.map((p) => (
          <div key={`${p.campaign_id}${p.address}`} className="flex items-center justify-between gap-2 text-xs">
            <span>#{p.rank} {shortAddr(p.address)} · {formatUsdc(BigInt(p.amount))} USDC</span>
            <button className="btn-primary !min-h-[36px]" disabled={!ready || busy} onClick={() => void sign(p)}>Sign</button>
          </div>
        ))}
      </div>
      <div className="card-pad space-y-2">
        <h3 className="label">Vault controls (owner wallet)</h3>
        <div className="flex gap-2"><button className="btn-soft" disabled={!ready || busy} onClick={() => void pause(true)}>Pause vault onchain</button><button className="btn-ghost" disabled={!ready || busy} onClick={() => void pause(false)}>Unpause</button></div>
        <p className="text-xs muted">Pausing is an onchain transaction. The site only reports it as paused after the receipt is confirmed.</p>
      </div>
      {log.length > 0 && <ul className="notice space-y-1 text-xs" role="status">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
    </div>
  );
}
