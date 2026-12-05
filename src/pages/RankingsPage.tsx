import { useState } from "react";
import { Share2 } from "lucide-react";
import { useNetwork } from "@/network/NetworkProvider";
import { useOnline } from "@/online/OnlineProvider";
import { useApiData } from "@/online/useApiData";
import type { LeaderRow } from "@/online/api";
import { Empty, ErrorBox, Loading, OnlineGate, SignInPrompt, shortAddr } from "@/components/Common";
import { GAMES } from "@/games/catalog";
import { shareUrl } from "@/config/site";
import { useI18n } from "@/i18n";

const PERIODS = ["daily", "weekly", "monthly", "seasonal", "alltime"] as const;
const SCOPES = ["global", "country", "india", "state", "district", "community", "friends"] as const;

interface Board {
  rows: LeaderRow[];
  total: number;
  periodStart: string;
}

export function RankingsPage() {
  const { t } = useI18n();
  const { network } = useNetwork();
  const online = useOnline();
  const [game, setGame] = useState("kanche");
  const [difficulty, setDifficulty] = useState("medium");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("alltime");
  const [scope, setScope] = useState<(typeof SCOPES)[number]>("global");
  const [region, setRegion] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const needsRegion = scope === "country" || scope === "state" || scope === "district" || scope === "community";
  const blocked = (needsRegion && !region) || (scope === "friends" && !online.sessionAddress);
  const board = useApiData<Board>(blocked ? null : "leaderboard", { game, difficulty, period, scope, region, search, offset, limit: 25 });
  const me = online.sessionAddress?.toLowerCase();

  const share = async (r: LeaderRow) => {
    const text = `${t("rank.shareText")} #${r.rank} ${game} (${r.score})`;
    const url = shareUrl(`/rankings?game=${game}`);
    try {
      if (navigator.share) await navigator.share({ title: "GullyArc", text, url });
      else await navigator.clipboard.writeText(`${text} ${url}`);
    } catch {
      /* user cancelled */
    }
  };

  return (
    <section className="space-y-3">
      <div>
        <h1 className="display text-2xl font-bold">{t("nav.rankings")}</h1>
        <p className="muted text-sm">{t("rank.intro")} {network?.name}</p>
      </div>
      <div className="card-pad grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Select label={t("rank.game")} value={game} onChange={(v) => { setGame(v); setOffset(0); }} options={GAMES.map((g) => [g.id, g.name])} />
        <Select label={t("kanche.difficulty")} value={difficulty} onChange={(v) => { setDifficulty(v); setOffset(0); }} options={[["easy", t("kanche.easy")], ["medium", t("kanche.medium")], ["hard", t("kanche.hard")]]} />
        <Select label={t("rank.period")} value={period} onChange={(v) => { setPeriod(v as typeof period); setOffset(0); }} options={PERIODS.map((p) => [p, t(`rank.p.${p}` as const)])} />
        <Select label={t("rank.scope")} value={scope} onChange={(v) => { setScope(v as typeof scope); setOffset(0); }} options={SCOPES.map((s) => [s, t(`rank.s.${s}` as const)])} />
        {needsRegion && (
          <label className="col-span-2 text-sm">
            <span className="label">{t("rank.region")}</span>
            <input className="field" value={region} maxLength={40} onChange={(e) => { setRegion(e.target.value); setOffset(0); }} placeholder={scope === "country" ? "IN" : ""} />
          </label>
        )}
        <label className="col-span-2 text-sm">
          <span className="label">{t("rank.search")}</span>
          <input className="field" value={search} maxLength={20} onChange={(e) => { setSearch(e.target.value); setOffset(0); }} />
        </label>
      </div>
      <p className="text-xs muted">{t("rank.verifiedOnly")}</p>
      <OnlineGate>
        {scope === "friends" && !online.sessionAddress && <SignInPrompt />}
        {needsRegion && !region && <Empty>{t("rank.needRegion")}</Empty>}
        {board.loading && !blocked && <Loading />}
        {board.error && <ErrorBox message={board.error} onRetry={board.reload} />}
        {board.data && board.data.rows.length === 0 && <Empty>{t("rank.empty")}</Empty>}
        {board.data && board.data.rows.length > 0 && (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <caption className="sr-only">{t("nav.rankings")}</caption>
              <thead><tr className="text-left text-xs muted"><th className="p-2">#</th><th className="p-2">{t("rank.player")}</th><th className="p-2 text-right">{t("kanche.score")}</th><th className="hidden p-2 text-right sm:table-cell">{t("games.accuracy")}</th><th className="p-2"><span className="sr-only">{t("rank.share")}</span></th></tr></thead>
              <tbody>
                {board.data.rows.map((r) => (
                  <tr key={r.address} className="border-t" style={{ borderColor: "var(--line)", background: r.address === me ? "var(--surface-2)" : undefined }}>
                    <td className="tnum p-2 font-bold">{r.rank}</td>
                    <td className="p-2"><span className="font-semibold">{r.username ?? shortAddr(r.address)}</span>{r.region && <span className="block text-xs muted">{r.region}</span>}</td>
                    <td className="tnum p-2 text-right font-bold">{r.score}</td>
                    <td className="tnum hidden p-2 text-right sm:table-cell">{r.accuracy}%</td>
                    <td className="p-2 text-right">{r.address === me && <button className="btn-ghost !min-h-[36px] !px-2" aria-label={t("rank.share")} onClick={() => void share(r)}><Share2 size={14} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between p-2 text-xs muted">
              <span>{t("rank.since")} {new Date(board.data.periodStart).toLocaleDateString()} · {board.data.total}</span>
              <span className="flex gap-1">
                <button className="btn-ghost !min-h-[36px]" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 25))}>{t("games.prev")}</button>
                <button className="btn-ghost !min-h-[36px]" disabled={offset + 25 >= board.data.total} onClick={() => setOffset(offset + 25)}>{t("games.next")}</button>
              </span>
            </div>
          </div>
        )}
      </OnlineGate>
    </section>
  );
}

function Select(props: { label: string; value: string; onChange: (v: string) => void; options: Array<[string, string]> }) {
  return (
    <label className="text-sm">
      <span className="label">{props.label}</span>
      <select className="field" value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        {props.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
