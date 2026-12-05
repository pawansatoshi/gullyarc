import { ExternalLink } from "lucide-react";
import { Link } from "@/router";
import { useI18n } from "@/i18n";
import { useNetwork } from "@/network/NetworkProvider";
import { GAMES } from "@/games/catalog";
import type { FeatureFlags } from "@/config/types";

const FEATURE_LABELS: Array<[keyof FeatureFlags, string]> = [
  ["publicReads", "Public reads"],
  ["walletConnect", "Wallet connection"],
  ["usdcTransfer", "USDC transfers"],
  ["faucet", "Test faucet"],
  ["contracts", "GullyArc contracts"],
  ["rankedPlay", "Ranked play"],
  ["tournaments", "Free tournaments"],
  ["rewards", "Reward claims"],
  ["checkout", "Checkout"],
];

function Readiness() {
  const { network } = useNetwork();
  if (!network) return <p className="notice-warn text-sm">No verified configuration for this network, so nothing is marked ready.</p>;
  return (
    <ul className="divide-y text-sm" style={{ borderColor: "var(--line)" }}>
      {FEATURE_LABELS.map(([k, label]) => {
        const r = network.flags[k];
        return (
          <li key={k} className="flex items-start justify-between gap-3 py-2">
            <div>
              <p className="font-semibold">{label}</p>
              {r.reason && <p className="text-xs muted">{r.reason}</p>}
            </div>
            <span className="chip shrink-0" style={r.state === "live" ? { background: "var(--test)", color: "#fff" } : undefined}>
              {r.state === "live" ? "Live" : r.state === "gated" ? "Gated" : "Unavailable"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function HomePage() {
  const { t } = useI18n();
  const playable = GAMES.filter((g) => g.status === "playable").length;
  return (
    <section className="space-y-3">
      <div className="card-pad space-y-3" style={{ background: "var(--surface-2)" }}>
        <p className="label">{t("app.tagline")}</p>
        <h1 className="display text-4xl font-bold leading-tight">{t("app.taglineHi")}</h1>
        <p className="muted text-sm">{t("games.free")}</p>
        <div className="flex flex-wrap gap-2">
          <Link to="/games/kanche" className="btn-primary">{t("games.playNow")}: {t("kanche.name")}</Link>
          <Link to="/games" className="btn-ghost">{t("games.title")}</Link>
        </div>
      </div>
      <div className="card-pad space-y-2">
        <h2 className="display text-lg font-bold">What works today</h2>
        <p className="text-sm">{playable} of {GAMES.length} games are playable. The rest are listed honestly as in development.</p>
        <Readiness />
      </div>
      <p className="notice text-sm">{t("safety.body")}</p>
    </section>
  );
}

export function RankingsPage() {
  const { t } = useI18n();
  const { network } = useNetwork();
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">{t("rank.title")}</h1>
      <p className="notice text-sm">{network ? `${network.name}: ` : ""}{t("rank.empty")}</p>
    </section>
  );
}

export function RewardsPage() {
  const { t } = useI18n();
  const { network } = useNetwork();
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">{t("rewards.title")}</h1>
      <p className="notice text-sm">{network ? `${network.name}: ` : ""}{t("rewards.empty")}</p>
      <p className="muted text-sm">GullyArc has no wagers, no paid entry and no player-funded prize pools. Any future reward is free to enter, funded by the project, and Testnet rewards carry no real value.</p>
    </section>
  );
}

const CONFIRMED_LINKS: Array<[string, string]> = [
  ["GitHub (Pawansatoshi)", "https://github.com/pawansatoshi"],
  ["GullyArc repository", "https://github.com/pawansatoshi/gullyarc"],
  ["X (founder account)", "https://x.com/pawansatoshix"],
];

export function AboutPage() {
  const { t } = useI18n();
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">GullyArc</h1>
      <p className="text-sm">{t("app.tagline")} {t("app.taglineHi")}</p>
      <div className="card-pad space-y-2">
        <h2 className="display text-lg font-bold">{t("founder.title")}: Pawansatoshi</h2>
        <p className="text-xs muted">{t("founder.note")} These are founder accounts, not separate official GullyArc project accounts.</p>
        <ul className="space-y-2">
          {CONFIRMED_LINKS.map(([name, url]) => (
            <li key={url}><a className="btn-soft w-full !justify-between" href={url} target="_blank" rel="noopener noreferrer">{name}<ExternalLink size={14} /></a></li>
          ))}
        </ul>
        <p className="text-xs muted">More community links (YouTube, Telegram, LinkedIn, Discord) will appear once the owner confirms them.</p>
      </div>
      <div className="card-pad space-y-2">
        <h2 className="display text-lg font-bold">Readiness on the selected network</h2>
        <Readiness />
      </div>
      <p className="text-xs muted">GullyArc is an independent project and is not endorsed by Circle or Arc.</p>
    </section>
  );
}

export function SafetyPage() {
  const { t } = useI18n();
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">{t("safety.title")}</h1>
      <p className="text-sm">{t("safety.body")}</p>
      <div className="card-pad space-y-2 text-sm">
        <h2 className="display text-lg font-bold">Privacy</h2>
        <p>Guest play stores preferences and personal bests only in your browser on this device. GullyArc does not ask for your location, identity documents, seed phrase or private key. Wallet addresses you connect are read from your wallet for balances and history lookups on the selected network.</p>
        <p>Accounts and server-side records are not enabled yet. When they are, you will be able to delete your data.</p>
        <h2 className="display text-lg font-bold">Terms (prototype)</h2>
        <p>GullyArc is a non-commercial prototype. Games are free. Testnet USDC has no real value. Mainnet financial features are disabled. Nothing here is financial advice, and no income, prize or airdrop is promised.</p>
        <h2 className="display text-lg font-bold">Report a problem</h2>
        <p>Open an issue at <a className="underline" href="https://github.com/pawansatoshi/gullyarc/issues" target="_blank" rel="noopener noreferrer">github.com/pawansatoshi/gullyarc/issues</a>.</p>
      </div>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className="space-y-3 text-center">
      <h1 className="display text-2xl font-bold">Page not found</h1>
      <Link to="/" className="btn-primary">Home</Link>
    </section>
  );
}
