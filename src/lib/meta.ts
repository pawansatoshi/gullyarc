import { SITE_URL } from "@/config/site";

const TITLES: Record<string, [string, string]> = {
  "/": ["GullyArc: Indian Roots. Global Gaming.", "Free traditional Indian street games on Arc. Play as a guest, no wallet needed."],
  "/games": ["Games | GullyArc", "Kanche, Gilli Danda, Pitthu, Lattu, Stapu and Kabaddi. All free."],
  "/rankings": ["Rankings | GullyArc", "Server-verified leaderboards by game, period and region."],
  "/tournaments": ["Tournaments | GullyArc", "Free-entry tournaments, daily challenges and private rooms."],
  "/rewards": ["Rewards | GullyArc", "Vault transparency and Testnet reward claims. Testnet USDC has no real value."],
  "/wallet": ["Wallet | GullyArc", "Connect a wallet, see your USDC balance, send and receive on Arc."],
  "/profile": ["Profile | GullyArc", "Your stats, badges and match history."],
  "/tutorials": ["Tutorials | GullyArc", "How to play every game, with captions."],
  "/transparency": ["Transparency | GullyArc", "Contract addresses, vault balance and source code."],
  "/about": ["About | GullyArc", "GullyArc by Pawansatoshi."],
  "/support": ["Support | GullyArc", "Help, wallet troubleshooting and appeals."],
  "/privacy": ["Privacy | GullyArc", "What GullyArc collects and what it does not."],
  "/terms": ["Terms | GullyArc", "Terms of use. Free games, no wagering."],
  "/safety": ["Responsible play | GullyArc", "Healthy play habits and safety guidance."],
};

/** Updates title, description and canonical for the current route (always pointing at the official domain). */
export function applyRouteMeta(path: string, gameName?: string): void {
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const [title, desc] = gameName ? [`${gameName} | GullyArc`, `Play ${gameName} free on GullyArc. No wallet needed.`] : (TITLES[clean] ?? ["GullyArc", TITLES["/"][1]]);
  document.title = title;
  const set = (sel: string, attr: string, value: string) => {
    let el = document.head.querySelector<HTMLElement>(sel);
    if (!el) return;
    el.setAttribute(attr, value);
    el = null;
  };
  set('meta[name="description"]', "content", desc);
  set('meta[property="og:title"]', "content", title);
  set('meta[property="og:description"]', "content", desc);
  set('link[rel="canonical"]', "href", `${SITE_URL}${clean === "/" ? "/" : clean}`);
  set('meta[property="og:url"]', "content", `${SITE_URL}${clean === "/" ? "/" : clean}`);
}
