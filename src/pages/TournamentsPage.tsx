import { useState } from "react";
import { Trophy } from "lucide-react";
import { Link, useRouter } from "@/router";
import { useNetwork } from "@/network/NetworkProvider";
import { useOnline } from "@/online/OnlineProvider";
import { useApiData } from "@/online/useApiData";
import { apiCall } from "@/online/api";
import { Empty, ErrorBox, Loading, OnlineGate, SignInPrompt, shortAddr } from "@/components/Common";
import { GAMES } from "@/games/catalog";
import { SITE_URL } from "@/config/site";
import { useI18n } from "@/i18n";

interface T {
  id: string; slug: string; title: string; game: string; difficulty: string; kind: string;
  startsAt: string; endsAt: string; status: string; maxAttempts: number; entries: number; registered?: boolean;
}
interface Standing { rank: number; address: string; username: string | null; score: number; accuracy: number }

export function TournamentsPage() {
  const { t } = useI18n();
  const { network } = useNetwork();
  const online = useOnline();
  const list = useApiData<{ tournaments: T[] }>("tournaments", {}, [online.sessionAddress]);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<string>();

  const register = async (id: string) => {
    if (!network) return;
    const r = await apiCall("tournaments/register", { method: "POST", chainId: network.chainId, body: { tournamentId: id } });
    setMsg(r.ok ? t("tour.registered") : r.error);
    list.reload();
  };

  return (
    <section className="space-y-3">
      <div>
        <h1 className="display text-2xl font-bold">{t("tour.title")}</h1>
        <p className="muted text-sm">{t("tour.intro")}</p>
      </div>
      <OnlineGate>
        {!online.sessionAddress && <SignInPrompt />}
        <DailyChallenges />
        <Rooms />
        {msg && <p className="notice text-sm" role="status">{msg}</p>}
        {list.loading && <Loading />}
        {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
        {list.data && list.data.tournaments.filter((x) => x.kind !== "daily").length === 0 && <Empty>{t("tour.none")}</Empty>}
        <ul className="space-y-2">
          {list.data?.tournaments.filter((x) => x.kind !== "daily").map((x) => (
            <li key={x.id} className="card-pad space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="display text-lg font-bold">{x.title}</h2>
                  <p className="text-xs muted">{GAMES.find((g) => g.id === x.game)?.name} · {x.difficulty} · {x.kind} · {t("tour.freeEntry")}</p>
                  <p className="text-xs muted tnum">{new Date(x.startsAt).toLocaleString()} → {new Date(x.endsAt).toLocaleString()} ({Intl.DateTimeFormat().resolvedOptions().timeZone}; UTC {x.startsAt.slice(11, 16)}–{x.endsAt.slice(11, 16)})</p>
                </div>
                <span className="chip capitalize">{x.status}</span>
              </div>
              <p className="text-xs muted">{x.entries} {t("tour.entries")} · {x.maxAttempts} {t("tour.attempts")}</p>
              <div className="flex flex-wrap gap-2">
                {x.status === "live" && x.registered && <Link to={`/games/${x.game}?t=${x.id}&d=${x.difficulty}`} className="btn-primary"><Trophy size={16} />{t("games.playNow")}</Link>}
                {(x.status === "live" || x.status === "upcoming") && !x.registered && online.sessionAddress && <button className="btn-soft" onClick={() => void register(x.id)}>{t("tour.register")}</button>}
                <button className="btn-ghost" onClick={() => setOpen(open === x.id ? null : x.id)}>{t("tour.standings")}</button>
              </div>
              {open === x.id && <Standings id={x.id} />}
            </li>
          ))}
        </ul>
      </OnlineGate>
    </section>
  );
}

function Standings({ id }: { id: string }) {
  const { t } = useI18n();
  const r = useApiData<{ finalized: boolean; rows: Standing[]; resultsHash?: string }>("tournaments/results", { id });
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorBox message={r.error} onRetry={r.reload} />;
  if (!r.data || r.data.rows.length === 0) return <Empty>{t("tour.noStandings")}</Empty>;
  return (
    <div className="space-y-1 text-sm">
      <p className="text-xs muted">{r.data.finalized ? `${t("tour.final")} · ${r.data.resultsHash?.slice(0, 12)}…` : t("tour.live")}</p>
      <ol>
        {r.data.rows.map((x) => (
          <li key={x.address} className="flex justify-between border-t py-1" style={{ borderColor: "var(--line)" }}>
            <span><span className="tnum font-bold">{x.rank}.</span> {x.username ?? shortAddr(x.address)}</span>
            <span className="tnum font-bold">{x.score}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs muted">{t("tour.tieBreak")}</p>
    </div>
  );
}

function DailyChallenges() {
  const { t } = useI18n();
  const online = useOnline();
  const { network } = useNetwork();
  const { navigate } = useRouter();
  const [msg, setMsg] = useState<string>();
  const [daily, setDaily] = useState<Record<string, T>>({});
  const load = async (game: string) => {
    if (!network) return;
    const r = await apiCall<T>("daily", { chainId: network.chainId, query: { game } });
    if (r.ok) setDaily((d) => ({ ...d, [game]: r.data }));
    else setMsg(r.error);
  };
  const join = async (x: T) => {
    if (!network) return;
    const r = await apiCall("tournaments/register", { method: "POST", chainId: network.chainId, body: { tournamentId: x.id } });
    if (!r.ok) setMsg(r.error);
    else navigate(`/games/${x.game}?t=${x.id}&d=${x.difficulty}`);
  };
  return (
    <div className="card-pad space-y-2">
      <h2 className="label">{t("tour.daily")}</h2>
      <p className="text-xs muted">{t("tour.dailyNote")}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {GAMES.map((g) => (
          <div key={g.id} className="notice space-y-1 text-xs">
            <p className="font-bold">{g.name}</p>
            {daily[g.id] ? (
              <button className="btn-primary !min-h-[36px] w-full" disabled={!online.sessionAddress} onClick={() => void join(daily[g.id])}>{t("games.playNow")}</button>
            ) : (
              <button className="btn-soft !min-h-[36px] w-full" onClick={() => void load(g.id)}>{t("tour.loadDaily")}</button>
            )}
          </div>
        ))}
      </div>
      {msg && <p className="text-xs" style={{ color: "var(--danger)" }}>{msg}</p>}
    </div>
  );
}

function Rooms() {
  const { t } = useI18n();
  const online = useOnline();
  const { network } = useNetwork();
  const { navigate, search } = useRouter();
  const [game, setGame] = useState("kanche");
  const [difficulty, setDifficulty] = useState("medium");
  const [code, setCode] = useState(() => new URLSearchParams(search).get("room")?.toUpperCase() ?? "");
  const [made, setMade] = useState<{ code: string; id: string } | null>(null);
  const [msg, setMsg] = useState<string>();
  if (!online.sessionAddress || !network) return null;
  const create = async () => {
    const r = await apiCall<{ code: string; id: string }>("rooms", { method: "POST", chainId: network.chainId, body: { game, difficulty } });
    if (r.ok) setMade(r.data);
    else setMsg(r.error);
  };
  const join = async () => {
    const r = await apiCall<{ id: string; game: string; difficulty: string }>("rooms/join", { method: "POST", chainId: network.chainId, body: { code } });
    if (r.ok) navigate(`/games/${r.data.game}?t=${r.data.id}&d=${r.data.difficulty}`);
    else setMsg(r.error);
  };
  return (
    <div className="card-pad space-y-2 text-sm">
      <h2 className="label">{t("tour.rooms")}</h2>
      <p className="text-xs muted">{t("tour.roomsNote")}</p>
      <div className="grid grid-cols-2 gap-2">
        <select className="field" value={game} onChange={(e) => setGame(e.target.value)} aria-label="Game">{GAMES.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
        <select className="field" value={difficulty} onChange={(e) => setDifficulty(e.target.value)} aria-label="Difficulty">{["easy", "medium", "hard"].map((d) => <option key={d}>{d}</option>)}</select>
      </div>
      <button className="btn-soft w-full" onClick={() => void create()}>{t("tour.createRoom")}</button>
      {made && (
        <div className="notice space-y-1">
          <p>{t("tour.roomCode")}: <b className="tnum text-lg">{made.code}</b></p>
          <button className="btn-primary w-full" onClick={() => navigate(`/games/${game}?t=${made.id}&d=${difficulty}`)}>{t("games.playNow")}</button>
          <button className="btn-ghost w-full" onClick={() => void navigator.clipboard.writeText(`${SITE_URL}/tournaments?room=${made.code}`)}>{t("tour.copyInvite")}</button>
        </div>
      )}
      <div className="flex gap-2"><input className="field" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={6} placeholder={t("tour.roomCode")} aria-label={t("tour.roomCode")} /><button className="btn-primary" onClick={() => void join()}>{t("tour.joinRoom")}</button></div>
      {msg && <p role="status" className="text-xs" style={{ color: "var(--danger)" }}>{msg}</p>}
    </div>
  );
}
