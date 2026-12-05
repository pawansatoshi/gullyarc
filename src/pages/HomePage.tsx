import { useEffect } from "react";
import { Link } from "@/router";
import { useI18n } from "@/i18n";
import { GAMES } from "@/games/catalog";
import type { GameId } from "@/games/core";
import { GameThumb } from "@/games/ui/Thumb";
import { Readiness } from "./InfoPages";
import { Logo } from "@/components/Logo";
import { Calendar, Trophy, Video, Wallet } from "lucide-react";

export function HomePage() {
  const { t } = useI18n();
  // capture an invitation code from ?ref= so it can be applied after sign-in
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[A-Za-z0-9]{6,10}$/.test(ref)) {
      try { localStorage.setItem("gullyarc:ref", ref.toUpperCase()); } catch { /* storage unavailable */ }
    }
  }, []);
  const playable = GAMES.filter((g) => g.status === "playable").length;
  return (
    <section className="space-y-4">
      <div className="card-pad relative overflow-hidden" style={{ background: "linear-gradient(135deg, var(--surface-2), var(--surface))" }}>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <p className="label">{t("app.tagline")}</p>
            <h1 className="display text-4xl font-bold leading-[1.05] sm:text-5xl" lang="hi">{t("app.taglineHi")}</h1>
            <p className="muted max-w-prose text-sm">{t("games.free")}</p>
          </div>
          <Logo size={56} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/games/kanche" className="btn-primary">{t("games.playNow")}: {t("kanche.name")}</Link>
          <Link to="/games" className="btn-ghost">{t("games.title")}</Link>
        </div>
      </div>

      <div>
        <h2 className="display mb-2 text-lg font-bold">{t("games.title")} ({playable}/{GAMES.length})</h2>
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {GAMES.map((g) => (
            <li key={g.id} className="w-24 shrink-0 text-center">
              <Link to={`/games/${g.id}`} className="block space-y-1">
                <GameThumb game={g.id as GameId} size={96} />
                <span className="block text-xs font-bold">{g.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Link to="/tournaments" className="card-pad flex items-center gap-2 text-sm font-bold"><Trophy size={18} />{t("tour.title")}</Link>
        <Link to="/tournaments" className="card-pad flex items-center gap-2 text-sm font-bold"><Calendar size={18} />{t("tour.daily")}</Link>
        <Link to="/wallet" className="card-pad flex items-center gap-2 text-sm font-bold"><Wallet size={18} />{t("nav.wallet")}</Link>
        <Link to="/tutorials" className="card-pad flex items-center gap-2 text-sm font-bold"><Video size={18} />{t("nav.tutorials")}</Link>
      </div>

      <div className="card-pad space-y-2">
        <h2 className="display text-lg font-bold">{t("home.ready")}</h2>
        <Readiness />
      </div>
      <p className="notice text-sm">{t("safety.body")}</p>
    </section>
  );
}
