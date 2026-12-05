import { useState, type ReactNode } from "react";
import { Gamepad2, Home, Settings, Trophy, User, Wallet as WalletIcon, Gift } from "lucide-react";
import { Link, useRouter } from "@/router";
import { Logo } from "./Logo";
import { NetworkSelector } from "./NetworkSelector";
import { NetworkStatus } from "./NetworkStatus";
import { SettingsSheet } from "./SettingsSheet";
import { useI18n } from "@/i18n";
import { useWallet } from "@/wallet/WalletProvider";
import { shortAddress } from "@/lib/money";
import type { TKey } from "@/i18n/en";

const NAV: Array<{ to: string; key: TKey; icon: typeof Home }> = [
  { to: "/", key: "nav.home", icon: Home },
  { to: "/games", key: "nav.games", icon: Gamepad2 },
  { to: "/rankings", key: "nav.rankings", icon: Trophy },
  { to: "/rewards", key: "nav.rewards", icon: Gift },
  { to: "/profile", key: "nav.profile", icon: User },
];

export function Shell({ children }: { children: ReactNode }) {
  const { path } = useRouter();
  const { t } = useI18n();
  const wallet = useWallet();
  const [settings, setSettings] = useState(false);
  const active = (to: string) => (to === "/" ? path === "/" : path.startsWith(to));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
      <header className="sticky top-0 z-30 space-y-2 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]" style={{ background: "var(--bg)", borderBottom: "1px solid var(--line)" }}>
        <div className="flex items-center gap-2">
          <Link to="/" className="flex min-h-[44px] items-center gap-2" aria-label="GullyArc home">
            <Logo size={34} />
            <span className="display text-xl font-bold">GullyArc</span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/wallet" className="btn-soft !px-3" aria-label={t("nav.wallet")}>
              <WalletIcon size={16} />
              <span className="tnum text-xs">{wallet.status === "connected" && wallet.account ? shortAddress(wallet.account) : t("wallet.connect")}</span>
            </Link>
            <button className="btn-ghost !px-3" onClick={() => setSettings(true)} aria-label="Settings, language and audio">
              <Settings size={18} />
            </button>
          </div>
        </div>
        <NetworkSelector />
      </header>

      <main className="flex-1 space-y-3 px-3 pb-28 pt-3">
        <NetworkStatus />
        {children}
        <footer className="pt-6 text-center text-xs muted">
          <p>GullyArc by Pawansatoshi · <Link to="/about" className="underline">About</Link> · <Link to="/safety" className="underline">{t("safety.title")}</Link></p>
          <p className="mt-1">Free skill games. No wagers. Testnet USDC has no real value.</p>
        </footer>
      </main>

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-3xl pb-[env(safe-area-inset-bottom)]" style={{ background: "var(--surface)", borderTop: "1px solid var(--line)" }}>
        <ul className="grid grid-cols-5">
          {NAV.map(({ to, key, icon: Icon }) => (
            <li key={to}>
              <Link to={to} aria-current={active(to) ? "page" : undefined} className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold" style={{ color: active(to) ? "var(--primary)" : "var(--ink-2)" }}>
                <Icon size={20} />
                {t(key)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {settings && <SettingsSheet onClose={() => setSettings(false)} />}
    </div>
  );
}
