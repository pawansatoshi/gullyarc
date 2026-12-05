import { useState, type ComponentType } from "react";
import { Play } from "lucide-react";
import { Link, useRouter } from "@/router";
import { useI18n } from "@/i18n";
import { GAMES } from "@/games/catalog";
import type { Difficulty, GameId } from "@/games/core";
import { KancheGame } from "@/games/kanche/KancheGame";
import { GameFrame, type PlayProps } from "@/games/ui/GameFrame";
import { GameThumb } from "@/games/ui/Thumb";
import { ArenaCast } from "@/games/ui/ArenaCast";
import { GameTutorial } from "@/games/GameTutorial";
import { GilliPlay } from "@/games/gilliDanda/GilliPlay";
import { PitthuPlay } from "@/games/pitthu/PitthuPlay";
import { LattuPlay } from "@/games/lattu/LattuPlay";
import { StapuPlay } from "@/games/stapu/StapuPlay";
import { KabaddiPlay } from "@/games/kabaddi/KabaddiPlay";

function KanchePlay({ seed, difficulty, paused, onFinish }: PlayProps) {
  return <KancheGame embed={{ seed, difficulty, paused, onFinish: (shots) => onFinish({ inputs: shots }) }} />;
}

const PLAYERS: Record<GameId, ComponentType<PlayProps>> = {
  kanche: KanchePlay,
  "gilli-danda": GilliPlay,
  pitthu: PitthuPlay,
  lattu: LattuPlay,
  stapu: StapuPlay,
  kabaddi: KabaddiPlay,
};

export function GamesPage() {
  const { t } = useI18n();
  return (
    <section className="space-y-3">
      <div>
        <h1 className="display text-2xl font-bold">{t("games.title")}</h1>
        <p className="muted text-sm">{t("games.free")}</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {GAMES.map((g) => (
          <li key={g.id} className="card-pad flex items-start gap-3">
            <GameThumb game={g.id as GameId} />
            <div className="min-w-0 flex-1">
              <h2 className="display text-lg font-bold">{g.name} <span className="muted text-sm font-normal">{g.hindi}</span></h2>
              <p className="muted text-sm">{g.blurb}</p>
              <p className="mt-1 text-xs muted">{g.modes.join(" · ")}</p>
              <Link to={`/games/${g.id}`} className="btn-primary mt-2"><Play size={16} />{t("games.playNow")}</Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function GamePage({ id }: { id: GameId }) {
  const { t } = useI18n();
  const info = GAMES.find((g) => g.id === id);
  const [tab, setTab] = useState<"challenge" | "classic">("challenge");
  const { search } = useRouter();
  const qs = new URLSearchParams(search);
  const tid = qs.get("t");
  const d = qs.get("d");
  const tournament = tid && /^[0-9a-f-]{36}$/.test(tid) && (d === "easy" || d === "medium" || d === "hard") ? { id: tid, difficulty: d as Difficulty } : undefined;
  if (!info) return null;
  const Play = PLAYERS[id];
  return (
    <section className="space-y-3">
      <div className="flex items-start gap-3">
        <GameThumb game={id} size={56} />
        <div>
          <h1 className="display text-2xl font-bold">{info.name} <span className="muted text-base font-normal">{info.hindi}</span></h1>
          <p className="muted text-sm">{t("games.free")}</p>
        </div>
      </div>
      {id === "kanche" && (
        <div className="grid grid-cols-2 gap-2" role="tablist">
          <button role="tab" aria-selected={tab === "challenge"} className={tab === "challenge" ? "btn-primary" : "btn-soft"} onClick={() => setTab("challenge")}>{t("games.tab.challenge")}</button>
          <button role="tab" aria-selected={tab === "classic"} className={tab === "classic" ? "btn-primary" : "btn-soft"} onClick={() => setTab("classic")}>{t("games.tab.classic")}</button>
        </div>
      )}
      <ArenaCast key={id} game={id} />
      {id === "kanche" && tab === "classic" ? <KancheGame /> : <GameFrame key={tid ?? "free"} game={id} Play={Play} tournament={tournament} />}
      <GameTutorial game={id} />
    </section>
  );
}
