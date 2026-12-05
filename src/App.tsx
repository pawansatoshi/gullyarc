import { Suspense, lazy } from "react";
import { Shell } from "@/components/Shell";
import { useRouter } from "@/router";
import { AboutPage, HomePage, NotFoundPage, RankingsPage, RewardsPage, SafetyPage } from "@/pages/InfoPages";

// Heavy routes are code-split so first load stays small on slow mobile data.
const GamesPage = lazy(() => import("@/pages/GamesPages").then((m) => ({ default: m.GamesPage })));
const KanchePage = lazy(() => import("@/pages/GamesPages").then((m) => ({ default: m.KanchePage })));
const ProfilePage = lazy(() => import("@/pages/GamesPages").then((m) => ({ default: m.ProfilePage })));
const WalletPage = lazy(() => import("@/pages/WalletPage").then((m) => ({ default: m.WalletPage })));

export function App() {
  const { path } = useRouter();
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  let page;
  switch (clean) {
    case "/": page = <HomePage />; break;
    case "/games": page = <GamesPage />; break;
    case "/games/kanche": page = <KanchePage />; break;
    case "/rankings": page = <RankingsPage />; break;
    case "/rewards": page = <RewardsPage />; break;
    case "/profile": page = <ProfilePage />; break;
    case "/wallet": page = <WalletPage />; break;
    case "/about": page = <AboutPage />; break;
    case "/safety": page = <SafetyPage />; break;
    default: page = <NotFoundPage />;
  }
  return (
    <Shell>
      <Suspense fallback={<div className="skeleton h-40" aria-busy="true" />}>{page}</Suspense>
    </Shell>
  );
}
