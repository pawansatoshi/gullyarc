# GullyArc traceability checklist

Source of truth: `GULLYARC_MASTER_SPECIFICATION.txt` (37 sections). Classification per the spec: VERIFIED WORKING, IMPLEMENTED BUT UNVERIFIED, BLOCKED (reason), NOT IMPLEMENTED. Updated: 2026-12-05 (end of phase 1-4 pass).

Test evidence this pass: `bun run check` = oxlint 0 errors, `tsc --noEmit` clean, vitest 35/35 passing (7 files); `forge test` 151/151 passing (7 suites, fuzz 512 runs, invariants 128 runs x depth 64); `vite build` succeeds.

| # | Section | Status | Evidence / what remains |
| --- | --- | --- | --- |
| 1 | Engineering ownership | IMPLEMENTED BUT UNVERIFIED | Work is committed in-repo. Free-tier only, no paid services added. Commercial features stay off. |
| 2 | Product vision | VERIFIED WORKING (partial) | Free guest play, no wagers or paid entry anywhere in code. Other games not built yet (see 11). |
| 3 | One site, two isolated networks | IMPLEMENTED BUT UNVERIFIED | One app, per-chain adapters, generation-guarded state, chain-keyed history. jsdom tests cover toggling and unavailable Mainnet. Backend/database isolation: NOT IMPLEMENTED (no backend yet). |
| 4 | Network config and verification | VERIFIED WORKING (Testnet) / BLOCKED (Mainnet) | Testnet probed live, see `NETWORKS.md`. Mainnet intentionally unconfigured until the owner confirms the mainnet disclaimer. |
| 5 | RPC selection, health, failover | VERIFIED WORKING (unit-tested) | `src/chain/rpcPool.ts` + 5 tests: wrong-chain exclusion, staleness, failover, dedup, write refusal. Multicall batching and WebSocket: NOT IMPLEMENTED. |
| 6 | LEFT/RIGHT network selector | IMPLEMENTED BUT UNVERIFIED | Component + jsdom tests (order, default, rapid toggle, persistence). Wallet switch/add flow coded to EIP-3326/3085 but not exercised with a real wallet. Real-device check by owner pending. |
| 7 | Non-custodial wallet | IMPLEMENTED BUT UNVERIFIED | EIP-6963 discovery, connect, balance, receive QR, send with review step, fee estimate, faucet link. No real wallet available in the build sandbox, so no on-chain transfer was made. WalletConnect/deep links: NOT IMPLEMENTED. |
| 8 | Transaction history | IMPLEMENTED BUT UNVERIFIED | Explorer USDC transfers + app-sent txs merged, coverage notice shown. Explorer response shape confirmed by live call. Pagination coded, not exercised with a wallet. |
| 9 | Branding / visual system | PARTIAL | Logo, favicon, PWA PNG icons (generated), OG card as SVG. Dark/light logo variants, banners, trophies, avatars: NOT IMPLEMENTED. OG image is SVG, so many social sites will not render it; PNG export pending. |
| 10 | UI/UX and routes | PARTIAL | Home, Games, Kanche, Rankings, Rewards, Profile, Wallet, About, Safety. Missing: lobby, tournaments, tutorials center, referrals, support form, transparency dashboard, owner control center, replays. |
| 11 | Game engine and library | PARTIAL | Kanche playable (engine tested, 11 tests). Gilli Danda, Pitthu, Lattu, Stapu, Kabaddi: NOT IMPLEMENTED, listed as in development. Canvas rendering not visually verified in a browser by me. |
| 12 | Modes and multiplayer | PARTIAL | Solo, vs bot, local two-player for Kanche. Async/real-time PvP, rooms, daily challenges: NOT IMPLEMENTED (need backend). |
| 13 | Fair play / anti-cheat | PARTIAL | Deterministic engine + replay function + input validation exist to be reused by a server validator. Server-side validation: NOT IMPLEMENTED. Scores are labeled unranked. |
| 14 | Leaderboards and profiles | NOT IMPLEMENTED | Pages state honestly that nothing is ranked. Local personal bests only. |
| 15 | Free tournaments and rewards | PARTIAL | Contracts written and tested (Registry, RewardVault). Backend, UI, funding and settlement: NOT IMPLEMENTED. |
| 16 | Smart contracts | VERIFIED WORKING (unit level) | `GullyArcRewardVault`, `GullyArcRegistry`: 151 forge tests pass, review found no material issues, Slither results in `SMART_CONTRACTS.md`. Achievements and checkout modules intentionally deferred. No independent audit. |
| 17 | Deployment and verification | BLOCKED | Needs the owner's own wallet address as contract owner and treasury; the shared platform deployer is not used as owner. Manifest `deployments/5042002.json` records `not-deployed`. Mainnet package: scripts NOT IMPLEMENTED. |
| 18 | Database and API | BLOCKED | Needs a free PostgreSQL-compatible service chosen and connected by the owner. `.env.example` lists names. |
| 19 | Localization (35+) | PARTIAL | English, Hindi, Hinglish (machine-assisted, unreviewed, labeled). 35 more target languages listed as "translation not started". RTL plumbing present (`dir` set), untested with real RTL content. |
| 20 | Voice, sound, accessibility | PARTIAL | Original WebAudio SFX, Speech Synthesis with real-voice detection and caption fallback, rate/volume, reduce motion, contrast, large text, keyboard aiming. No WCAG audit run. |
| 21 | Tutorials and video | PARTIAL | Written rules for Kanche in-page. Interactive guided practice: NOT IMPLEMENTED. Videos: NOT PRODUCED (no screen recording tool in the build sandbox). |
| 22 | Founder branding | VERIFIED WORKING | Only the three confirmed links are shown. YouTube/Telegram/LinkedIn/Discord withheld pending owner confirmation. Admin editing of links: NOT IMPLEMENTED. |
| 23 | Referrals/community | NOT IMPLEMENTED | |
| 24 | Revenue model | PARTIAL | Commercial features off and shown as gated. Revenue dashboard: NOT IMPLEMENTED. |
| 25 | Treasury | BLOCKED | Needs owner wallet and signed-challenge flow. |
| 26 | Owner control center | NOT IMPLEMENTED | Needs backend and owner wallet. |
| 27 | Stack / performance | PARTIAL | Vite + React + TS + Tailwind + viem (spec suggested Next.js; Vite is what this workspace runs, same deployment target). Routes code-split. No device benchmarks taken. |
| 28 | PWA | IMPLEMENTED BUT UNVERIFIED | Manifest, icons, service worker (static assets only, never API/RPC/wallet), offline page. Not tested on a device; update toast UI not built. |
| 29 | Security/privacy | PARTIAL | CSP + security headers in `vercel.json`, no secrets in repo, no key handling. Privacy/terms/safety page is brief. No external audit. |
| 30 | SEO/discovery | PARTIAL | Meta/OG tags. Sitemap, robots, per-route metadata: NOT IMPLEMENTED. |
| 31 | QA / dual-network regression | PARTIAL | See test counts above. E2E and real-wallet network tests: NOT IMPLEMENTED. No Android manual testing was done. |
| 32 | GitHub, CI, docs | PARTIAL | Docs added. GitHub Actions CI: NOT IMPLEMENTED. Push needs GitHub authorization from the owner. |
| 33 | Vercel deployment | PARTIAL | Static build deployed to https://arc-studio-ce54693caafe401ea19170d2.vercel.app (HTTP 200 on `/`, `/games/kanche`, `/wallet`, `/sw.js`, manifest, icons; CSP and security headers present). `gullyarc.vercel.app` returned 404 when checked, so that alias is not assigned to this project. Database, API and admin protection: not deployed (not built). |
| 34 | Operations/recovery | NOT IMPLEMENTED | |
| 35 | Roadmap | Phases 1, 3 (mostly), 4 (contracts only) done; 2 partial | Continue at phase 2 completion, 5, 6... |
| 36 | Mainnet activation checklist | NOT STARTED (by design) | Gated. |
| 37 | Acceptance criteria | NOT MET | Material blockers remain; see the final report. |
