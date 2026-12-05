import { Lock, Play } from "lucide-react";
import { Link } from "@/router";
import { useI18n } from "@/i18n";
import { GAMES, KANCHE_RULES } from "@/games/catalog";
import { KancheGame } from "@/games/kanche/KancheGame";
import { loadBests } from "@/games/scores";

export function GamesPage() {
  const { t } = useI18n();
  return (
    <section className="space-y-3">
      <div>
        <h1 className="display text-2xl font-bold">{t("games.title")}</h1>
        <p className="muted text-sm">{t("games.free")}</p>
      </div>
      <ul className="space-y-2">
        {GAMES.map((g) => (
          <li key={g.id} className="card-pad flex items-start gap-3">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-lg font-bold" style={{ background: "var(--surface-2)" }} aria-hidden>{g.hindi.slice(0, 2)}</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="display text-lg font-bold">{g.name}</h2>
                <span className="chip">{g.status === "playable" ? "Playable" : t("games.comingSoon")}</span>
              </div>
              <p className="muted text-sm">{g.blurb}</p>
              {g.modes.length > 0 && <p className="mt-1 text-xs muted">Modes: {g.modes.join(" · ")}</p>}
              {g.note && <p className="mt-1 text-xs muted">{g.note}</p>}
            </div>
            {g.status === "playable" ? (
              <Link to={`/games/${g.id}`} className="btn-primary self-center"><Play size={16} />{t("games.playNow")}</Link>
            ) : (
              <button className="btn-ghost self-center" disabled title={g.note}><Lock size={16} />{t("games.comingSoon")}</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function KanchePage() {
  const { t } = useI18n();
  return (
    <section className="space-y-3">
      <div>
        <h1 className="display text-2xl font-bold">{t("kanche.name")} <span className="muted text-base font-normal">· {t("kanche.sub")}</span></h1>
        <p className="muted text-sm">{t("games.free")} {t("games.unranked")}</p>
      </div>
      <KancheGame />
      <details className="card-pad">
        <summary className="cursor-pointer text-base font-bold">{t("games.howTo")} / {t("kanche.rulesTitle")}</summary>
        <div className="mt-2 space-y-2 text-sm">
          <p>{KANCHE_RULES.background}</p>
          <ol className="list-decimal space-y-1 pl-5">{KANCHE_RULES.digital.map((r) => <li key={r}>{r}</li>)}</ol>
          <h3 className="label">Beginner tips</h3>
          <ul className="list-disc pl-5">{KANCHE_RULES.tips.map((r) => <li key={r}>{r}</li>)}</ul>
          <h3 className="label">Common mistakes</h3>
          <ul className="list-disc pl-5">{KANCHE_RULES.mistakes.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="notice">{KANCHE_RULES.reward}</p>
        </div>
      </details>
    </section>
  );
}

export function ProfilePage() {
  const { t } = useI18n();
  const bests = loadBests();
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">{t("profile.title")}</h1>
      <div className="card-pad space-y-2">
        <h2 className="label">{t("profile.bests")}</h2>
        {bests.length === 0 ? (
          <p className="muted text-sm">{t("profile.none")}</p>
        ) : (
          <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
            {bests.map((b) => (
              <li key={`${b.game}-${b.mode}-${b.difficulty}`} className="flex items-center justify-between py-2 text-sm">
                <span className="capitalize">{b.game} · {b.mode} · {b.difficulty}</span>
                <span className="tnum font-bold">{b.score}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="notice text-sm">
        Accounts, usernames, regions, XP and match history need the persistent database, which is not connected yet. Guest bests above are stored only on this device.
      </p>
    </section>
  );
}
