import { useEffect, useState } from "react";
import { Copy, Trash2, Users } from "lucide-react";
import { useNetwork } from "@/network/NetworkProvider";
import { useOnline } from "@/online/OnlineProvider";
import { useApiData } from "@/online/useApiData";
import { apiCall } from "@/online/api";
import { Empty, ErrorBox, Loading, OnlineGate, SignInPrompt, shortAddr } from "@/components/Common";
import { loadBests } from "@/games/scores";
import { shareUrl } from "@/config/site";
import { useI18n } from "@/i18n";

interface ProfileData {
  address: string;
  profile: { username: string | null; avatar: string | null; country: string | null; state: string | null; district: string | null; community: string | null } | null;
  xp: number;
  games: Array<{ game: string; best: number; matches: number }>;
  achievements: Array<{ badge: string; at: string }>;
  recent: Array<{ id: string; game: string; difficulty: string; score: number; accuracy: number; status: string; at: string }>;
}

export function ProfilePage() {
  const { t } = useI18n();
  const online = useOnline();
  const bests = loadBests();
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">{t("profile.title")}</h1>
      <div className="card-pad space-y-2">
        <h2 className="label">{t("profile.bests")}</h2>
        <p className="text-xs muted">{t("profile.localNote")}</p>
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
      <OnlineGate>{online.sessionAddress ? <OnlineProfile address={online.sessionAddress} /> : <SignInPrompt />}</OnlineGate>
    </section>
  );
}

function OnlineProfile({ address }: { address: string }) {
  const { t } = useI18n();
  const { network } = useNetwork();
  const online = useOnline();
  const data = useApiData<ProfileData>("profile", { address });
  const [form, setForm] = useState({ username: "", avatar: "", country: "", state: "", district: "", community: "" });
  const [msg, setMsg] = useState<string>();
  useEffect(() => {
    const p = data.data?.profile;
    if (p) setForm({ username: p.username ?? "", avatar: p.avatar ?? "", country: p.country ?? "", state: p.state ?? "", district: p.district ?? "", community: p.community ?? "" });
  }, [data.data]);
  const avatars = useApiData<{ avatars: string[] }>("avatars");

  const post = async (path: string, body: Record<string, unknown> = {}) => {
    if (!network) return undefined;
    return apiCall<unknown>(path, { method: "POST", chainId: network.chainId, body });
  };
  const save = async () => {
    const r = await post("profile", form);
    setMsg(r?.ok ? t("profile.saved") : r?.error);
    data.reload();
  };
  const del = async () => {
    if (!window.confirm(t("profile.deleteConfirm"))) return;
    const r = await post("profile/delete");
    setMsg(r?.ok ? t("profile.deleted") : r?.error);
    data.reload();
  };

  if (data.loading) return <Loading />;
  if (data.error) return <ErrorBox message={data.error} onRetry={data.reload} />;
  const d = data.data;
  return (
    <div className="space-y-3">
      <div className="card-pad space-y-1 text-sm">
        <h2 className="label">{t("profile.onlineTitle")} · {network?.name}</h2>
        <p>{d?.profile?.username ?? shortAddr(address)} · <span className="tnum">{d?.xp ?? 0}</span> XP <span className="text-xs muted">({t("profile.xpNote")})</span></p>
        <button className="btn-ghost !min-h-[36px]" onClick={() => void online.signOut()}>{t("profile.signOut")}</button>
      </div>

      <div className="card-pad space-y-2 text-sm">
        <h2 className="label">{t("profile.edit")}</h2>
        <label className="block"><span className="label">{t("profile.username")}</span><input className="field" maxLength={20} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
        <label className="block"><span className="label">{t("profile.avatar")}</span>
          <select className="field" value={form.avatar} onChange={(e) => setForm({ ...form, avatar: e.target.value })}><option value="" />{avatars.data?.avatars.map((a) => <option key={a} value={a}>{a}</option>)}</select>
        </label>
        <p className="text-xs muted">{t("profile.regionNote")}</p>
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">{t("profile.country")}</span><input className="field" maxLength={2} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value.toUpperCase() })} placeholder="IN" /></label>
          <label><span className="label">{t("profile.state")}</span><input className="field" maxLength={40} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></label>
          <label><span className="label">{t("profile.district")}</span><input className="field" maxLength={40} value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} /></label>
          <label><span className="label">{t("profile.community")}</span><input className="field" maxLength={40} value={form.community} onChange={(e) => setForm({ ...form, community: e.target.value })} /></label>
        </div>
        <button className="btn-primary w-full" onClick={() => void save()}>{t("profile.save")}</button>
        {msg && <p role="status" className="text-xs">{msg}</p>}
      </div>

      <div className="card-pad space-y-1 text-sm">
        <h2 className="label">{t("profile.stats")}</h2>
        {d && d.games.length === 0 ? <p className="muted">{t("profile.noOnline")}</p> : d?.games.map((g) => <p key={g.game} className="flex justify-between"><span className="capitalize">{g.game}</span><span className="tnum">{t("profile.best")} {g.best} · {g.matches}</span></p>)}
        <h3 className="label mt-2">{t("profile.achievements")}</h3>
        {d && d.achievements.length === 0 ? <p className="muted">{t("profile.noAchievements")}</p> : <div className="flex flex-wrap gap-1">{d?.achievements.map((a) => <span key={a.badge} className="chip">{a.badge}</span>)}</div>}
      </div>

      <div className="card-pad space-y-1 text-sm">
        <h2 className="label">{t("profile.history")}</h2>
        {d && d.recent.length === 0 ? <p className="muted">{t("profile.noOnline")}</p> : d?.recent.map((m) => (
          <p key={m.id} className="flex justify-between border-t py-1 text-xs" style={{ borderColor: "var(--line)" }}>
            <span className="capitalize">{m.game} · {m.difficulty} · {new Date(m.at).toLocaleDateString()}</span>
            <span className="tnum">{m.status === "verified" ? m.score : m.status}</span>
          </p>
        ))}
        <p className="text-xs muted">{t("profile.replayNote")}</p>
      </div>

      <Social />
      <button className="btn-ghost w-full" onClick={() => void del()} style={{ color: "var(--danger)" }}><Trash2 size={16} />{t("profile.delete")}</button>
    </div>
  );
}

function Social() {
  const { t } = useI18n();
  const { network } = useNetwork();
  const ref = useApiData<{ code: string; joined: number; qualified: number; points: number }>("referral");
  const friends = useApiData<{ friends: Array<{ friend: string; username: string | null }> }>("friends");
  const [code, setCode] = useState(() => { try { return localStorage.getItem("gullyarc:ref") ?? ""; } catch { return ""; } });
  const [friend, setFriend] = useState("");
  const [msg, setMsg] = useState<string>();
  const act = async (path: string, body: Record<string, unknown>) => {
    if (!network) return;
    const r = await apiCall(path, { method: "POST", chainId: network.chainId, body });
    setMsg(r.ok ? t("profile.saved") : r.error);
    friends.reload();
    ref.reload();
  };
  return (
    <div className="card-pad space-y-2 text-sm">
      <h2 className="label flex items-center gap-1"><Users size={14} />{t("profile.community")}</h2>
      {ref.data && (
        <>
          <p>{t("profile.inviteCode")}: <b className="tnum">{ref.data.code}</b>
            <button className="btn-ghost !min-h-[32px] !px-2" aria-label="Copy" onClick={() => void navigator.clipboard.writeText(shareUrl(`/?ref=${ref.data?.code}`))}><Copy size={14} /></button></p>
          <p className="text-xs muted">{ref.data.qualified}/{ref.data.joined} {t("profile.qualified")} · {ref.data.points} {t("profile.pointsNote")}</p>
        </>
      )}
      <div className="flex gap-2"><input className="field" placeholder={t("profile.enterCode")} value={code} maxLength={10} onChange={(e) => setCode(e.target.value)} /><button className="btn-soft" onClick={() => void act("referral/use", { code })}>{t("profile.apply")}</button></div>
      <div className="flex gap-2"><input className="field" placeholder="0x…" value={friend} onChange={(e) => setFriend(e.target.value)} /><button className="btn-soft" onClick={() => void act("friends/add", { friend })}>{t("profile.addFriend")}</button></div>
      {friends.data?.friends.length === 0 ? <Empty>{t("profile.noFriends")}</Empty> : <ul>{friends.data?.friends.map((f) => <li key={f.friend} className="flex justify-between py-1 text-xs"><span>{f.username ?? shortAddr(f.friend)}</span><button className="underline" onClick={() => void act("block", { address: f.friend })}>{t("profile.block")}</button></li>)}</ul>}
      {msg && <p role="status" className="text-xs">{msg}</p>}
      <p className="text-xs muted">{t("profile.safetyNote")}</p>
    </div>
  );
}
