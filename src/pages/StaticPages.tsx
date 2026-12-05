import { useState } from "react";
import { Download, ExternalLink, Volume2 } from "lucide-react";
import { Link } from "@/router";
import { useApiData } from "@/online/useApiData";
import { useI18n } from "@/i18n";
import { usePrefs } from "@/prefs/PrefsProvider";
import { speak } from "@/audio/audio";
import { GAMES } from "@/games/catalog";
import { TUTORIALS_EN, TUTORIALS_HI } from "@/games/tutorials";
import type { GameId } from "@/games/core";
import { FOUNDER, REPO_URL, SITE_URL, TAGLINE, TAGLINE_HI } from "@/config/site";

interface SocialLink { url: string; provenance: "confirmed" | "owner-supplied" }
const FALLBACK_LINKS: Record<string, SocialLink> = {
  github: { url: "https://github.com/pawansatoshi", provenance: "confirmed" },
  x: { url: "https://x.com/pawansatoshix", provenance: "confirmed" },
};

export function AboutPage() {
  const { t } = useI18n();
  const social = useApiData<{ links: Record<string, SocialLink> }>("social");
  const links = social.data?.links ?? FALLBACK_LINKS;
  return (
    <section className="space-y-3">
      <div className="card-pad space-y-1">
        <h1 className="display text-2xl font-bold">{t("about.title")}</h1>
        <p className="display font-semibold" style={{ color: "var(--primary)" }}>{TAGLINE}</p>
        <p lang="hi">{TAGLINE_HI}</p>
        <p className="muted text-sm">{t("about.body")}</p>
      </div>
      <div className="card-pad space-y-2 text-sm">
        <h2 className="label">{t("about.founder")}: {FOUNDER}</h2>
        <ul className="space-y-1">
          {Object.entries(links).map(([k, v]) => (
            <li key={k} className="flex items-center justify-between gap-2">
              <a className="inline-flex items-center gap-1 capitalize underline" href={v.url} target="_blank" rel="noopener noreferrer">{k} <ExternalLink size={12} /></a>
              <span className="text-xs muted">{v.provenance === "confirmed" ? t("about.confirmed") : t("about.ownerSupplied")}</span>
            </li>
          ))}
          <li><a className="inline-flex items-center gap-1 underline" href={REPO_URL} target="_blank" rel="noopener noreferrer">{t("about.source")} <ExternalLink size={12} /></a></li>
        </ul>
        <p className="text-xs muted">{t("about.linksNote")}</p>
      </div>
      <p className="text-xs muted">{t("about.disclaimer")}</p>
      <div className="grid grid-cols-2 gap-2"><Link to="/support" className="btn-soft">{t("nav.support")}</Link><Link to="/transparency" className="btn-soft">{t("nav.transparency")}</Link></div>
    </section>
  );
}

function Doc({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card-pad space-y-3 text-sm leading-relaxed">
      <h1 className="display text-2xl font-bold">{title}</h1>
      {children}
    </section>
  );
}

export function PrivacyPage() {
  return (
    <Doc title="Privacy">
      <p>GullyArc collects as little as possible. Guest play stores your personal bests only on your device.</p>
      <p><b>If you sign in with a wallet</b> we store your public wallet address, a username and avatar you choose, optional self-declared region fields (country, state, district, community), your verified match records and the inputs needed to re-check them. Your address is public onchain data. We never ask for or store a seed phrase or private key.</p>
      <p><b>What we do not collect:</b> precise location, device fingerprints, identity documents, contacts or microphone input.</p>
      <p><b>Your controls:</b> you can edit or remove optional fields, block and report players, and delete your profile in Profile. Deleting clears your username, avatar, region, notifications, friends, blocks and invitations. Verified match rows remain, linked only to your public address, so past rankings stay honest.</p>
      <p><b>Children:</b> basic games need no wallet and no purchase. Financial features need a wallet and are not intended for children. We run no behavioural advertising and show no ads at present.</p>
      <p><b>Storage:</b> match data is kept in a PostgreSQL database; local settings stay in your browser. This text describes the product as built; it is not legal advice, and a legal review is required before any commercial launch.</p>
    </Doc>
  );
}

export function TermsPage() {
  return (
    <Doc title="Terms of use">
      <p>GullyArc is a free-to-play game project by {FOUNDER}. Every game is free. There is no wagering, no paid entry, no pooled player stakes and no gambling.</p>
      <p><b>Testnet USDC has no real value.</b> Any Testnet reward is a demonstration, may be changed or stopped, and is not income, a promise of earnings or an airdrop. There is no GullyArc token.</p>
      <p><b>Mainnet</b> real-value operations are disabled. Nothing on this site asks you to spend or stake real funds.</p>
      <p><b>Fair play:</b> scores are verified on the server by replaying your inputs. Attempts that cannot be reproduced, are impossible, or look automated are rejected, and accounts can be disqualified. You can appeal through Support.</p>
      <p><b>Your wallet:</b> you alone approve every signature and transaction. You are responsible for your wallet and for any transaction you approve.</p>
      <p>The project is provided as is, without warranty. GullyArc is not endorsed by Circle or Arc.</p>
    </Doc>
  );
}

export function ResponsiblePage() {
  const { t } = useI18n();
  return (
    <Doc title={t("nav.safety")}>
      <p>Games should be fun. Take a break every 30 to 45 minutes, especially on a phone.</p>
      <ul className="list-disc pl-5">
        <li>All GullyArc games are free. If anything ever asks you to pay to enter or to win, it is not GullyArc.</li>
        <li>Never share your seed phrase or private key. GullyArc will never ask for it.</li>
        <li>Testnet USDC is for trying the app. Do not treat it as money.</li>
        <li>Parents: basic games need no wallet, no signup and no purchase.</li>
        <li>Use Report and Block in Profile if another player makes you uncomfortable. There is no open chat.</li>
      </ul>
      <p>If gaming is affecting your sleep, studies, work or wallet, please talk to someone you trust.</p>
    </Doc>
  );
}

export function SupportPage() {
  const { t } = useI18n();
  return (
    <Doc title={t("nav.support")}>
      <p>Found a bug, want to appeal a disqualification, or report a player? Open an issue on the project page (do not post secrets) or reach the founder through the confirmed links on the About page.</p>
      <p><a className="btn-primary" href={`${REPO_URL}/issues/new`} target="_blank" rel="noopener noreferrer">GitHub issues <ExternalLink size={14} /></a></p>
      <h2 className="label">Wallet troubleshooting</h2>
      <ul className="list-disc pl-5">
        <li>Wallet will not connect: open GullyArc inside your wallet's built-in browser, or install a browser wallet and reload.</li>
        <li>Wrong network: use the Testnet / Mainnet switch in the header, then approve the switch in your wallet. If it refuses, add Arc Testnet manually from the Wallet page.</li>
        <li>No USDC: use the official Testnet faucet link on the Wallet page (Testnet only).</li>
        <li>Sent a transfer but nothing shows: open the explorer link from the history row; some history can lag.</li>
      </ul>
      <h2 className="label">Install as an app</h2>
      <p>Android Chrome: open the menu and choose Install app (or Add to Home screen). Offline practice works after one online visit; offline scores are never ranked.</p>
    </Doc>
  );
}

interface Clip { id: string; title: string; lines: Array<{ en: string; hi: string }> }

const PLATFORM: Clip[] = [
  { id: "preview", title: "GullyArc in 30 seconds", lines: [{ en: "GullyArc brings traditional Indian street games to your phone.", hi: "गलीआर्क पारंपरिक भारतीय गली के खेल आपके फ़ोन पर लाता है।" }, { en: "Every game is free and needs no wallet.", hi: "हर खेल मुफ़्त है और वॉलेट नहीं चाहिए।" }, { en: "Switch between Testnet and Mainnet at the top.", hi: "ऊपर से टेस्टनेट और मेननेट बदलिए।" }] },
  { id: "wallet", title: "Connect a wallet", lines: [{ en: "Open the Wallet tab and tap Connect.", hi: "वॉलेट टैब खोलकर कनेक्ट दबाइए।" }, { en: "Choose your wallet and approve the connection. We never ask for a seed phrase.", hi: "अपना वॉलेट चुनकर अनुमति दीजिए। हम कभी सीड फ़्रेज़ नहीं माँगते।" }] },
  { id: "switch", title: "Switch networks", lines: [{ en: "Tap TESTNET on the left or MAINNET on the right.", hi: "बाएँ TESTNET या दाएँ MAINNET दबाइए।" }, { en: "Your wallet will ask to switch or add the network. Approve it, or add it manually.", hi: "वॉलेट नेटवर्क बदलने या जोड़ने को कहेगा। अनुमति दीजिए।" }] },
  { id: "faucet", title: "Get Testnet USDC", lines: [{ en: "On the Testnet Wallet page open the official faucet.", hi: "टेस्टनेट वॉलेट पेज पर आधिकारिक फ़ॉसेट खोलिए।" }, { en: "Testnet USDC has no real value.", hi: "टेस्टनेट USDC का कोई असली मूल्य नहीं।" }] },
  { id: "send", title: "Send and receive USDC", lines: [{ en: "Enter the recipient and amount, then review the network, token, fee and total.", hi: "प्राप्तकर्ता और राशि भरकर नेटवर्क, शुल्क और कुल देखिए।" }, { en: "Confirm in your wallet. Pending, then finalized, appears in History.", hi: "वॉलेट में पुष्टि कीजिए। इतिहास में स्थिति दिखेगी।" }] },
  { id: "tournament", title: "Join a free tournament", lines: [{ en: "Sign in with your wallet, register for free, then play with the shared seed.", hi: "वॉलेट से साइन इन करें, मुफ़्त पंजीकरण करें और खेलें।" }, { en: "Winners are decided by the server from replayed, verified scores.", hi: "विजेता सर्वर पर सत्यापित स्कोर से तय होते हैं।" }] },
  { id: "claim", title: "Claim a Testnet reward", lines: [{ en: "When a funded campaign has a signed reward for you, press Claim in Rewards.", hi: "रिवॉर्ड्स में साइन किया हुआ इनाम हो तो क्लेम दबाइए।" }, { en: "Your wallet sends the claim. The receipt appears in your history.", hi: "आपका वॉलेट क्लेम भेजता है। रसीद इतिहास में दिखती है।" }] },
  { id: "pwa", title: "Install GullyArc", lines: [{ en: "In Chrome open the menu and choose Install app.", hi: "क्रोम मेनू में इंस्टॉल ऐप चुनिए।" }, { en: "Practice games work offline, but offline scores are never ranked.", hi: "प्रैक्टिस ऑफ़लाइन चलती है, पर ऑफ़लाइन स्कोर रैंक नहीं होते।" }] },
];

function gameClips(): Clip[] {
  return GAMES.map((g) => {
    const en = TUTORIALS_EN[g.id as GameId];
    const hi = TUTORIALS_HI[g.id as GameId];
    return { id: g.id, title: `How to play ${g.name}`, lines: en.steps.map((s, i) => ({ en: `${s.title}. ${s.text}`, hi: `${hi.steps[i]?.title ?? ""}. ${hi.steps[i]?.text ?? ""}` })) };
  });
}

function vtt(clip: Clip, lang: "en" | "hi"): string {
  const ts = (sec: number) => `00:${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}.000`;
  return `WEBVTT\n\n${clip.lines.map((l, i) => `${ts(i * 6)} --> ${ts(i * 6 + 5)}\n${l[lang]}`).join("\n\n")}\n`;
}

export function TutorialsPage() {
  const { t, info } = useI18n();
  const { prefs } = usePrefs();
  const [open, setOpen] = useState<string>();
  const clips = [...PLATFORM, ...gameClips()];
  const download = (c: Clip, lang: "en" | "hi") => {
    const url = URL.createObjectURL(new Blob([vtt(c, lang)], { type: "text/vtt" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${c.id}.${lang}.vtt`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">{t("nav.tutorials")}</h1>
      <p className="notice text-sm">{t("tut.pending")}</p>
      <ul className="space-y-2">
        {clips.map((c) => (
          <li key={c.id} className="card-pad space-y-2 text-sm">
            <button className="flex w-full items-center justify-between text-left font-bold" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? undefined : c.id)}>{c.title}<span className="chip">{t("tut.script")}</span></button>
            {open === c.id && (
              <div className="space-y-2">
                {c.lines.map((l, i) => <p key={i} className="muted"><span className="tnum">{i + 1}.</span> {l.en}<br /><span lang="hi">{l.hi}</span></p>)}
                <div className="flex flex-wrap gap-2">
                  <button className="btn-soft !min-h-[36px]" onClick={() => speak(c.lines.map((l) => l.en).join(" "), info.speech, prefs.speechRate, prefs.volume)}><Volume2 size={14} />{t("games.readAloud")}</button>
                  <button className="btn-ghost !min-h-[36px]" onClick={() => download(c, "en")}><Download size={14} />EN .vtt</button>
                  <button className="btn-ghost !min-h-[36px]" onClick={() => download(c, "hi")}><Download size={14} />HI .vtt</button>
                  <Link to={GAMES.some((g) => g.id === c.id) ? `/games/${c.id}` : c.id === "wallet" || c.id === "send" || c.id === "faucet" || c.id === "switch" ? "/wallet" : c.id === "tournament" ? "/tournaments" : c.id === "claim" ? "/rewards" : "/games"} className="btn-ghost !min-h-[36px]">{t("tut.tryIt")}</Link>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TransparencyPage() {
  const { t } = useI18n();
  return (
    <section className="space-y-3">
      <h1 className="display text-2xl font-bold">{t("nav.transparency")}</h1>
      <p className="muted text-sm">{t("tr.intro")}</p>
      <div className="grid gap-2 text-sm">
        <Link to="/rewards" className="btn-primary">{t("tr.vault")}</Link>
        <a className="btn-soft" href={REPO_URL} target="_blank" rel="noopener noreferrer">{t("tr.source")}</a>
        <a className="btn-soft" href={`${REPO_URL}/blob/main/CHECKLIST.md`} target="_blank" rel="noopener noreferrer">{t("tr.checklist")}</a>
        <a className="btn-soft" href={`${REPO_URL}/blob/main/DEPLOYMENTS.md`} target="_blank" rel="noopener noreferrer">{t("tr.deployments")}</a>
      </div>
      <p className="text-xs muted">Official site: {SITE_URL}</p>
    </section>
  );
}
