import { Suspense, lazy } from "react";
import { Shell } from "@/components/Shell";
import { useRouter } from "@/router";
import { isGameId } from "@/games/registry";
import { NotFoundPage } from "@/pages/InfoPages";
import { HomePage } from "@/pages/HomePage";

// Heavy routes are code-split so first load stays small on slow mobile data.
const lazyPage = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const GamesPage = lazyPage(() => import("@/pages/GamesPages"), "GamesPage");
const WalletPage = lazyPage(() => import("@/pages/WalletPage"), "WalletPage");
const RankingsPage = lazyPage(() => import("@/pages/RankingsPage"), "RankingsPage");
const TournamentsPage = lazyPage(() => import("@/pages/TournamentsPage"), "TournamentsPage");
const RewardsPage = lazyPage(() => import("@/pages/RewardsPage"), "RewardsPage");
const ProfilePage = lazyPage(() => import("@/pages/ProfilePage"), "ProfilePage");
const AdminPage = lazyPage(() => import("@/pages/AdminPage"), "AdminPage");
const AboutPage = lazyPage(() => import("@/pages/StaticPages"), "AboutPage");
const PrivacyPage = lazyPage(() => import("@/pages/StaticPages"), "PrivacyPage");
const TermsPage = lazyPage(() => import("@/pages/StaticPages"), "TermsPage");
const ResponsiblePage = lazyPage(() => import("@/pages/StaticPages"), "ResponsiblePage");
const SupportPage = lazyPage(() => import("@/pages/StaticPages"), "SupportPage");
const TutorialsPage = lazyPage(() => import("@/pages/StaticPages"), "TutorialsPage");
const TransparencyPage = lazyPage(() => import("@/pages/StaticPages"), "TransparencyPage");
const GamePage = lazy(() => import("@/pages/GamesPages").then((m) => ({ default: m.GamePage })));

export function App() {
  const { path } = useRouter();
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  let page;
  switch (clean) {
    case "/": page = <HomePage />; break;
    case "/games": page = <GamesPage />; break;
    case "/rankings": page = <RankingsPage />; break;
    case "/tournaments": page = <TournamentsPage />; break;
    case "/rewards": page = <RewardsPage />; break;
    case "/profile": page = <ProfilePage />; break;
    case "/wallet": page = <WalletPage />; break;
    case "/admin": page = <AdminPage />; break;
    case "/about": page = <AboutPage />; break;
    case "/privacy": page = <PrivacyPage />; break;
    case "/terms": page = <TermsPage />; break;
    case "/safety": page = <ResponsiblePage />; break;
    case "/support": page = <SupportPage />; break;
    case "/tutorials": page = <TutorialsPage />; break;
    case "/transparency": page = <TransparencyPage />; break;
    default: {
      const m = /^\/games\/([a-z-]+)$/.exec(clean);
      page = m && isGameId(m[1]) ? <GamePage id={m[1]} /> : <NotFoundPage />;
    }
  }
  return (
    <Shell>
      <Suspense fallback={<div className="skeleton h-40" aria-busy="true" />}>{page}</Suspense>
    </Shell>
  );
}
