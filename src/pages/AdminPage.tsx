import { useState } from "react";
import { Octagon } from "lucide-react";
import { useNetwork } from "@/network/NetworkProvider";
import { useOnline } from "@/online/OnlineProvider";
import { useWallet } from "@/wallet/WalletProvider";
import { useApiData } from "@/online/useApiData";
import { apiCall } from "@/online/api";
import { useRpcStatus } from "@/network/useRpcStatus";
import { Empty, ErrorBox, Loading, OnlineGate, SignInPrompt, shortAddr } from "@/components/Common";
import { AdminRewards } from "./AdminRewards";
import { getManifest } from "@/config/contracts";
import { GAMES } from "@/games/catalog";
import { LANGUAGES } from "@/i18n";
import { formatUsdc } from "@/lib/money";
import type { NetworkConfig } from "@/config/types";

const TABS = ["overview", "tournaments", "rewards", "players", "anticheat", "reports", "settings", "revenue", "contracts", "audit"] as const;
type Tab = (typeof TABS)[number];

/** Private owner control center. The server re-checks owner status on every call; this UI gate is only a convenience. */
export function AdminPage() {
  const { network } = useNetwork();
  const online = useOnline();
  const wallet = useWallet();
  const [tab, setTab] = useState<Tab>("overview");
  return (
    <section className="space-y-3">
      <div>
        <h1 className="display text-2xl font-bold">Owner control center</h1>
        <p className="muted text-sm">Network: <b>{network?.name ?? "unavailable"}</b>. Every action below applies to this network only.</p>
      </div>
      <OnlineGate>
        {!online.sessionAddress ? (
          <div className="space-y-2">
            <p className="notice text-sm">Sign in with the owner wallet ({wallet.account ? shortAddr(wallet.account) : "not connected"}). There is no password.</p>
            <SignInPrompt />
          </div>
        ) : !online.sessionAdmin || !network ? (
          <ErrorBox message="This wallet is not the owner for this network. Admin access is refused by the server." />
        ) : (
          <>
            <div className="flex flex-wrap gap-1" role="tablist">
              {TABS.map((x) => <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? "btn-primary !min-h-[36px]" : "btn-soft !min-h-[36px]"} onClick={() => setTab(x)}>{x}</button>)}
            </div>
            {tab === "overview" && <Overview />}
            {tab === "tournaments" && <AdminTournaments network={network} />}
            {tab === "rewards" && <AdminRewards network={network} />}
            {tab === "players" && <Players />}
            {tab === "anticheat" && <AntiCheat />}
            {tab === "reports" && <Reports />}
            {tab === "settings" && <Settings />}
            {tab === "revenue" && <Revenue />}
            {tab === "contracts" && <Contracts network={network} />}
            {tab === "audit" && <Audit />}
          </>
        )}
      </OnlineGate>
    </section>
  );
}

function usePost() {
  const { network } = useNetwork();
  return async (path: string, body: Record<string, unknown> = {}) => (network ? apiCall<unknown>(path, { method: "POST", chainId: network.chainId, body }) : { ok: false as const, status: 0, error: "No network" });
}

function Overview() {
  const o = useApiData<Record<string, unknown> & { flags: Record<string, unknown> }>("admin/overview");
  const { network } = useNetwork();
  const rpc = useRpcStatus(network, 0);
  if (o.loading) return <Loading />;
  if (o.error) return <ErrorBox message={o.error} onRetry={o.reload} />;
  const d = o.data!;
  return (
    <div className="space-y-2 text-sm">
      <div className="grid grid-cols-2 gap-2">
        {(["players", "verifiedMatches", "rejectedMatches", "tournaments", "openReports", "pendingSignatures"] as const).map((k) => (
          <div key={k} className="card-pad"><p className="label">{k}</p><p className="display tnum text-2xl font-bold">{String(d[k])}</p></div>
        ))}
      </div>
      <p className="notice">Maintenance: <b>{String(d.flags.maintenance ?? false)}</b> · Reward distribution halted: <b>{String(d.flags.halted ?? false)}</b> (offchain flags). Latest block via server: {String(d.rpcBlock ?? "unavailable")}</p>
      <div className="card-pad"><h3 className="label">RPC monitoring (measured from your browser)</h3>
        {rpc.probes.map((p) => <p key={p.id} className="flex justify-between text-xs"><span>{p.label}</span><span className="tnum">{p.ok ? `${p.latencyMs} ms · block ${p.block}` : p.error ?? "unavailable"}</span></p>)}
      </div>
    </div>
  );
}

function AdminTournaments({ network }: { network: NetworkConfig }) {
  const post = usePost();
  const list = useApiData<{ tournaments: Array<{ id: string; title: string; status: string; entries: number; endsAt: string }> }>("tournaments");
  const [f, setF] = useState({ title: "", game: "kanche", difficulty: "medium", kind: "tournament", days: "7", attempts: "3" });
  const [msg, setMsg] = useState<string>();
  const create = async () => {
    const start = new Date();
    const r = await post("admin/tournaments", { title: f.title, game: f.game, difficulty: f.difficulty, kind: f.kind, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + Number(f.days) * 86400_000).toISOString(), maxAttempts: Number(f.attempts) });
    setMsg(r.ok ? "Tournament scheduled (UTC). Free entry." : r.error);
    list.reload();
  };
  const act = async (path: string, id: string) => {
    const r = await post(path, { tournamentId: id });
    setMsg(r.ok ? JSON.stringify(r.data) : r.error);
    list.reload();
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="card-pad space-y-2">
        <h3 className="label">Schedule a free-entry tournament on {network.name}</h3>
        <input className="field" placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <select className="field" value={f.game} onChange={(e) => setF({ ...f, game: e.target.value })}>{GAMES.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
          <select className="field" value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })}>{["easy", "medium", "hard"].map((d) => <option key={d}>{d}</option>)}</select>
          <select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{["tournament", "weekly", "monthly", "seasonal"].map((d) => <option key={d}>{d}</option>)}</select>
          <input className="field" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} inputMode="numeric" aria-label="Days open" />
        </div>
        <button className="btn-primary w-full" onClick={() => void create()}>Schedule</button>
        {msg && <p role="status" className="text-xs">{msg}</p>}
      </div>
      {list.data?.tournaments.map((t) => (
        <div key={t.id} className="card-pad space-y-1">
          <p className="font-bold">{t.title} <span className="chip">{t.status}</span></p>
          <p className="text-xs muted break-all">{t.id} · {t.entries} entries · ends {new Date(t.endsAt).toLocaleString()}</p>
          <div className="flex gap-2">
            {(t.status === "closed") && <button className="btn-primary !min-h-[36px]" onClick={() => void act("admin/tournaments/finalize", t.id)}>Finalize winners</button>}
            {(t.status === "upcoming" || t.status === "live") && <button className="btn-ghost !min-h-[36px]" onClick={() => void act("admin/tournaments/cancel", t.id)}>Cancel</button>}
          </div>
        </div>
      ))}
    </div>
  );
}

function Players() {
  const post = usePost();
  const [s, setS] = useState("");
  const [msg, setMsg] = useState<string>();
  const list = useApiData<{ rows: Array<{ address: string; username: string | null; matches: string }> }>("admin/players", { search: s });
  return (
    <div className="space-y-2 text-sm">
      <input className="field" placeholder="Search username or address" value={s} onChange={(e) => setS(e.target.value)} />
      {list.data?.rows.length === 0 && <Empty>No players yet.</Empty>}
      {list.data?.rows.map((p) => (
        <div key={p.address} className="card-pad flex items-center justify-between gap-2 text-xs">
          <span>{p.username ?? shortAddr(p.address)} · {p.matches} matches</span>
          <span className="flex gap-1">
            <button className="btn-soft !min-h-[32px]" onClick={async () => { const r = await post("admin/disqualify", { address: p.address, reason: "Owner review" }); setMsg(r.ok ? "Disqualified" : r.error); }}>Disqualify</button>
            <button className="btn-ghost !min-h-[32px]" onClick={async () => { const r = await post("admin/reinstate", { address: p.address }); setMsg(r.ok ? "Reinstated" : r.error); }}>Reinstate</button>
          </span>
        </div>
      ))}
      {msg && <p role="status" className="text-xs">{msg}</p>}
    </div>
  );
}

function AntiCheat() {
  const s = useApiData<{ rows: Array<{ address: string; rejected: string; verified: string; reasons: string[] }> }>("admin/suspicious");
  if (s.loading) return <Loading />;
  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs muted">Accounts with 2 or more server-rejected attempts in 7 days. Rejections are never trusted into rankings; this list is for human review.</p>
      {s.data?.rows.length === 0 && <Empty>Nothing suspicious in the last 7 days.</Empty>}
      {s.data?.rows.map((r) => <div key={r.address} className="card-pad text-xs"><b>{shortAddr(r.address)}</b> · rejected {r.rejected} · verified {r.verified}<br />{r.reasons.join("; ")}</div>)}
    </div>
  );
}

function Reports() {
  const r = useApiData<{ rows: Array<{ id: string; reporter: string; target: string | null; reason: string; status: string }> }>("admin/reports");
  const post = usePost();
  if (r.loading) return <Loading />;
  return (
    <div className="space-y-2 text-sm">
      {r.data?.rows.length === 0 && <Empty>No reports.</Empty>}
      {r.data?.rows.map((x) => (
        <div key={x.id} className="card-pad space-y-1 text-xs">
          <p>{x.reason}</p><p className="muted">from {shortAddr(x.reporter)} about {x.target ? shortAddr(x.target) : "n/a"} · {x.status}</p>
          {x.status === "open" && <button className="btn-soft !min-h-[32px]" onClick={async () => { await post("admin/reports/resolve", { id: x.id, status: "reviewed" }); r.reload(); }}>Mark reviewed</button>}
        </div>
      ))}
    </div>
  );
}

function Settings() {
  const o = useApiData<{ flags: Record<string, unknown> }>("admin/overview");
  const social = useApiData<{ links: Record<string, { url: string; provenance: string }> }>("social");
  const post = usePost();
  const [msg, setMsg] = useState<string>();
  const [key, setKey] = useState("youtube");
  const [url, setUrl] = useState("");
  const setFlag = async (k: "maintenance" | "halted", v: boolean) => {
    const r = await post("admin/flag", { key: k, value: v });
    setMsg(r.ok ? `${k} = ${v} (offchain flag; this is NOT an onchain pause)` : r.error);
    o.reload();
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="card-pad space-y-2">
        <h3 className="label">Maintenance and emergency halt (this network)</h3>
        <button className="btn-soft w-full" onClick={() => void setFlag("maintenance", !o.data?.flags.maintenance)}>{o.data?.flags.maintenance ? "Turn maintenance OFF" : "Turn maintenance ON"}</button>
        <button className="btn-primary w-full" style={{ background: "var(--danger)" }} onClick={() => void setFlag("halted", !o.data?.flags.halted)}><Octagon size={16} />{o.data?.flags.halted ? "Resume ranked play and reward distribution" : "EMERGENCY HALT: stop new ranked play and reward distribution"}</button>
        <p className="text-xs muted">The halt is an offchain switch. It does not pause the vault contract. Use the Rewards tab to send the onchain pause, which is reported only after its receipt.</p>
        {msg && <p role="status" className="text-xs">{msg}</p>}
      </div>
      <div className="card-pad space-y-2">
        <h3 className="label">Social links (site-wide)</h3>
        {social.data && Object.entries(social.data.links).map(([k, v]) => <p key={k} className="flex justify-between text-xs"><span>{k}</span><span className="muted">{v.provenance}</span></p>)}
        <div className="flex gap-2">
          <select className="field !w-32" value={key} onChange={(e) => setKey(e.target.value)}>{["github", "x", "youtube", "telegram", "discord", "linkedin"].map((k) => <option key={k}>{k}</option>)}</select>
          <input className="field" placeholder="https://… (empty removes)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn-soft" onClick={async () => { const r = await post("admin/social", { key, url }); setMsg(r.ok ? "Saved" : r.error); social.reload(); }}>Save</button>
        </div>
      </div>
      <div className="card-pad space-y-1">
        <h3 className="label">Languages</h3>
        <p className="text-xs muted">Ready: {LANGUAGES.filter((l) => l.status === "ready").map((l) => l.native).join(", ")}. Others are listed as not yet translated.</p>
      </div>
    </div>
  );
}

function Revenue() {
  const { network } = useNetwork();
  const r = useApiData<{ actual: { income: string; costs: string }; testDemonstrations: { income: string; costs: string }; hypotheticalProjections: null; rows: Array<{ id: string; kind: string; amount: string; is_test: boolean; note: string | null }> }>("admin/revenue");
  const post = usePost();
  const [f, setF] = useState({ kind: "sponsorship", amount: "", isTest: true, note: "" });
  const [msg, setMsg] = useState<string>();
  if (r.loading) return <Loading />;
  const d = r.data;
  return (
    <div className="space-y-3 text-sm">
      <p className="notice">Commercial features are OFF. Actual income is zero until a real receipt is recorded. Testnet demonstrations are listed separately and never counted as income. No projections are shown.</p>
      {d && <div className="grid grid-cols-2 gap-2">
        <div className="card-pad"><p className="label">Actual income</p><p className="tnum text-xl font-bold">{formatUsdc(BigInt(d.actual.income))}</p></div>
        <div className="card-pad"><p className="label">Test demos (not real)</p><p className="tnum text-xl font-bold">{formatUsdc(BigInt(d.testDemonstrations.income))}</p></div>
      </div>}
      <div className="card-pad space-y-2">
        <h3 className="label">Record an entry</h3>
        <select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{["product-sale", "sponsorship", "subscription", "ad", "creator-support", "expense", "reward-expense", "refund", "treasury-receipt"].map((k) => <option key={k}>{k}</option>)}</select>
        <input className="field" placeholder="Amount in USDC micro-units (6 decimals)" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.isTest} disabled={!network?.isRealValue} onChange={(e) => setF({ ...f, isTest: e.target.checked })} /> Testnet demonstration (not real income){!network?.isRealValue && " (forced on this network)"}</label>
        <input className="field" placeholder="Note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <button className="btn-primary w-full" onClick={async () => { const x = await post("admin/revenue", { kind: f.kind, amount: Number(f.amount), isTest: f.isTest, note: f.note || undefined }); setMsg(x.ok ? "Recorded" : x.error); r.reload(); }}>Save entry</button>
        {msg && <p role="status" className="text-xs">{msg}</p>}
      </div>
      <a className="btn-soft" href={`/api/admin/revenue?chainId=${network?.chainId}&format=csv`}>Export CSV</a>
    </div>
  );
}

function Contracts({ network }: { network: NetworkConfig }) {
  const m = getManifest(network);
  const t = useApiData<{ vault: { usdcBalance: string; totalReserved: string; available: string; paused: boolean } | null; vaultError?: string }>("transparency");
  if (!m) return <Empty>No contracts are deployed on {network.name}. Mainnet deployment is not configured.</Empty>;
  return (
    <div className="space-y-2 text-sm">
      {[m.vault, m.registry].map((c) => (
        <div key={c.address} className="card-pad text-xs"><b>{c.name}</b><br /><a className="underline break-all" href={`${network.explorer}/address/${c.address}?tab=contract`} target="_blank" rel="noopener noreferrer">{c.address}</a><br />deploy tx {shortAddr(c.deployTx)} · block {c.block}</div>
      ))}
      {t.data?.vault && <p className="notice tnum">Vault: balance {formatUsdc(BigInt(t.data.vault.usdcBalance))} · reserved {formatUsdc(BigInt(t.data.vault.totalReserved))} · available {formatUsdc(BigInt(t.data.vault.available))} · paused {String(t.data.vault.paused)}</p>}
      {t.data?.vaultError && <ErrorBox message={t.data.vaultError} />}
    </div>
  );
}

function Audit() {
  const a = useApiData<{ rows: Array<{ id: string; actor: string; action: string; detail: unknown; created_at: string }> }>("admin/audit");
  if (a.loading) return <Loading />;
  return (
    <ul className="space-y-1 text-xs">
      {a.data?.rows.map((r) => <li key={r.id} className="card-pad"><b>{r.action}</b> · {shortAddr(r.actor)} · {new Date(r.created_at).toLocaleString()}<br /><span className="muted break-all">{JSON.stringify(r.detail)}</span></li>)}
      {a.data?.rows.length === 0 && <Empty>No actions recorded yet.</Empty>}
    </ul>
  );
}
