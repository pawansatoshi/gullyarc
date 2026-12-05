import type { GameId } from "../core";

/** Original vector thumbnails, one per game. */
export function GameThumb({ game, size = 72 }: { game: GameId; size?: number }) {
  const bg = (
    <>
      <rect width="72" height="72" rx="18" fill="#f4ead9" />
      <rect y="46" width="72" height="26" fill="#d6a96b" />
    </>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 72 72" role="img" aria-label={`${game} thumbnail`} className="shrink-0 overflow-hidden rounded-2xl">
      {bg}
      {game === "kanche" && (
        <>
          <circle cx="36" cy="48" r="20" fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeDasharray="4 4" />
          <circle cx="30" cy="44" r="7" fill="#2775ca" /><circle cx="42" cy="44" r="7" fill="#18794e" /><circle cx="36" cy="55" r="7" fill="#c43b6b" />
          <circle cx="36" cy="30" r="6" fill="#f59e0b" /><circle cx="33.5" cy="27.5" r="1.8" fill="#fff" />
        </>
      )}
      {game === "gilli-danda" && (
        <>
          <path d="M14 58 L48 22" stroke="#7a4a22" strokeWidth="5" strokeLinecap="round" />
          <path d="M44 42 l8 -4 l4 5 l-8 4 z" fill="#c9894f" />
          <path d="M50 30 q8 -10 16 -2" stroke="#b4532f" strokeWidth="2" fill="none" strokeDasharray="3 3" />
        </>
      )}
      {game === "pitthu" && (
        <>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} x={36 - (26 - i * 3) / 2} y={58 - i * 6} width={26 - i * 3} height="5.4" rx="2" fill={["#8a5a3c", "#a06a45", "#7a4d33"][i % 3]} />)}
          <circle cx="12" cy="52" r="6" fill="#c43b6b" />
        </>
      )}
      {game === "lattu" && (
        <>
          <path d="M36 62 L20 26 Q36 14 52 26 Z" fill="#b4532f" />
          <rect x="22" y="30" width="7" height="12" fill="#f59e0b" /><rect x="39" y="30" width="7" height="12" fill="#18794e" />
          <rect x="33" y="8" width="5" height="14" fill="#6b4426" />
        </>
      )}
      {game === "stapu" && (
        <>
          {[0, 1, 2, 3].map((i) => <rect key={i} x="22" y={58 - i * 12} width="28" height="12" fill={i === 1 ? "rgba(245,158,11,.5)" : "rgba(255,255,255,.35)"} stroke="#fff" strokeWidth="2" />)}
          <circle cx="36" cy="46" r="4" fill="#c43b6b" />
        </>
      )}
      {game === "kabaddi" && (
        <>
          <rect x="8" y="14" width="56" height="44" fill="none" stroke="#fffbe8" strokeWidth="2.5" />
          <line x1="36" y1="14" x2="36" y2="58" stroke="#fffbe8" strokeWidth="2.5" />
          <circle cx="26" cy="36" r="6" fill="#b4532f" />
          {[[46, 24], [52, 36], [46, 48]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="5" fill="#2b3a67" />)}
        </>
      )}
    </svg>
  );
}
