# GULLYARC — FINAL COMPLETE DEVELOPMENT AND PRODUCTION RELEASE MANDATE

Act as the principal software architect, senior full-stack engineer, blockchain engineer, game developer, UI/UX designer, security engineer, QA engineer and DevOps engineer.

Take complete engineering ownership of the existing GullyArc project.

All six games and all 37 sections of the master specification are approved for development. Do not repeatedly ask for permission to develop individual features.

## 1. PROJECT INFORMATION

Project: GullyArc
Founder: Pawansatoshi
Tagline: Indian Roots. Global Gaming.

GitHub:
https://github.com/pawansatoshi/gullyarc

Master specification:
https://raw.githubusercontent.com/pawansatoshi/gullyarc/main/GULLYARC_MASTER_SPECIFICATION.txt

Official target production website:
https://gullyarc.vercel.app/

Existing Vercel project:
gullyarc-tkwf

Owner device: Android smartphone.

Development budget: Zero.

Read all 37 sections directly from the repository. Maintain a persistent requirement-by-requirement checklist. If context limits apply, read the specification section by section.

Do not rebuild completed work.

## 2. VERCEL DOMAIN CORRECTION — MANDATORY

The desired domain https://gullyarc.vercel.app/ has already been assigned as an alias to the existing production deployment.

However, permanent project-level domain mapping remains unresolved because an older empty Vercel project holds the domain registration.

Existing active project ID:
prj_YZjT7eDVfEsNtkLG16MZGXQ29Nh3

Existing empty project ID:
prj_JljWjCkZUxarVa1gunJ3J4Jtw9f3

Complete permanent domain mapping safely:

- Verify both existing projects.
- Confirm the older project is empty.
- Release the desired domain from the empty project using an authorized supported workflow.
- Permanently attach gullyarc.vercel.app to the active production project.
- Preserve all existing deployments, GitHub integration, environment variables and working functionality.
- Rename the active project to gullyarc if safely possible.
- Ensure future main branch deployments automatically update gullyarc.vercel.app.
- Update canonical URLs, sitemap, metadata, README, sharing links and wallet integration configuration.
- Redirect the old tkwf URL to the official domain where supported.
- Do not delete projects or deployments without necessary authorization.
- Do not create another randomly suffixed project.
- Do not purchase a domain or activate paid services.

The official public URL must remain:

https://gullyarc.vercel.app/

## 3. COMPLETE ALL SIX GAMES

Develop, test and release all six games in one comprehensive implementation cycle.

KANCHE:
Authentic marble physics, touch aiming, shot power, collisions, friction, ring-out scoring and accuracy challenges.

GILLI DANDA:
Launching, timing-based striking, physics trajectory, distance scoring and accuracy.

PITTHU / LAGORI:
Seven-stone stacking, ball throwing, collisions, rebuilding, attack and defense mechanics.

LATTU:
Pull-string launching, spinning, balance, stability and spin duration.

STAPU / HOPSCOTCH:
Numbered traditional courts, marker throwing, movement, jumping and timing challenges.

KABADDI:
Raider and defender mechanics, tagging, movement, raid timers, team scoring and computer opponents.

Each game must include:

- Fully playable mechanics.
- Original professional game graphics.
- Authentic Indian playground environments.
- Smooth animations.
- Android touch controls.
- Guest Play without wallet.
- Single-player mode.
- Computer opponent where applicable.
- Easy, Medium and Hard difficulty.
- Local multiplayer where applicable.
- Online multiplayer or asynchronous challenges.
- Daily challenges.
- Personal records.
- Verified leaderboard integration.
- Tournament compatibility.
- Testnet reward eligibility.
- Interactive How to Play tutorial.
- Voice guidance and sound effects.
- Pause, restart, exit and replay.
- Fullscreen and landscape support.
- Offline practice where feasible.

Do not mark unfinished games as playable.

Do not declare the game library complete until all six games pass functional tests.

## 4. PREMIUM UI/UX

Transform the existing basic interface into a premium professional gaming platform.

Use original illustrations, realistic game elements, immersive playgrounds, attractive game thumbnails and professional typography.

Fix narrow text columns, awkward spacing, broken fonts and oversized empty areas.

Create a responsive mobile-first interface supporting affordable Android phones, tablets and desktop browsers.

Include:

- Original GullyArc logo and favicon.
- Light and dark themes.
- Attractive game library.
- Player avatars.
- Achievements and badges.
- Daily challenges.
- Multiplayer lobby.
- Private rooms.
- Tournament center.
- Wallet dashboard.
- Rewards center.
- Rankings.
- Match history.
- Replay center.
- Help and support.
- Founder profile.
- Transparency dashboard.
- Secure owner administration.

Bottom navigation:

Home | Games | Rankings | Rewards | Profile

All visible buttons must work or show an honest unavailable status.

## 5. UNIFIED TESTNET AND MAINNET

Use one repository, one website, one shared UI and one shared game engine.

Keep a permanently visible network selector:

LEFT: TESTNET
RIGHT: MAINNET

Green theme for Testnet.
Blue theme for Mainnet.

Verify the latest official Arc configuration before implementation.

Official references:
https://docs.arc.network/
https://github.com/circlefin/skills

Implement:

- Automatic wallet network-switch requests.
- Automatic network-add requests.
- Wallet approval and rejection handling.
- Latest verified RPC endpoints.
- Latency-aware RPC selection.
- Automatic same-network RPC failover.
- RPC health monitoring.
- Account change handling.
- Network mismatch protection.
- Separate network clients.
- Separate contract deployment manifests.
- Separate balances.
- Separate transaction histories.
- Separate leaderboards.
- Separate matches and tournaments.
- Separate reward records.
- Separate treasury records.
- Chain-specific authentication and signatures.
- Independent network feature flags.

Use chainId as the mandatory partition key throughout the backend, database, caches and blockchain interfaces.

Never mix Testnet and Mainnet records.

Test repeated switching in both directions.

Never break Testnet while developing Mainnet.

Prepare complete Mainnet-compatible architecture now so future activation does not require merging separate applications or rewriting shared functionality.

Keep real-value Mainnet financial operations disabled until independent security review, legal compliance, suitable hosting and owner authorization are satisfied.

## 6. WALLET AND USDC

Support compatible EVM wallets including MetaMask, Brave Wallet, Bitget Wallet, Trust Wallet, Rabby and supported WalletConnect integrations.

Implement:

- Connect and disconnect.
- Network switching and addition.
- Live USDC balance.
- Send USDC.
- Receive USDC.
- QR code.
- Copy wallet address.
- Official Testnet faucet.
- Fee estimation.
- Recipient validation.
- Transaction confirmation.
- Pending, failed and finalized transactions.
- Incoming and outgoing history.
- Reward claim history.
- Explorer links.
- Mobile wallet troubleshooting.

Use exact integer arithmetic and correct native and ERC20 decimal precision.

Never double-count native and ERC20 representations.

Require explicit wallet confirmation for transfers.

Never request seed phrases or private keys.

Never fabricate balances, transfers or settlement receipts.

## 7. APPROVED OWNER AND REWARD WALLETS

Owner and Treasury Wallet:

0x9AD9f53ca18B5879bF50B46f3074a095Bc8C4dCF

Reward Signer Wallet:

0x7be492697B2bBE912dd65c5a6f7537073B23821E

Validate both addresses.

Use the owner wallet for contract ownership, treasury and authorized administration.

Use the separate reward signer exclusively for reward authorization.

Do not grant the reward signer ownership or treasury withdrawal permissions.

Verify ownership through signed challenges when necessary.

A public address alone does not provide signing capability. Implement secure owner-controlled signing and keep automated signing disabled until properly configured.

Never expose credentials or private keys.

## 8. SMART CONTRACTS

Complete secure modular contracts:

- GullyArcRegistry.
- GullyArcRewardVault.
- GullyArcTournamentManager.
- GullyArcScoreRegistry.
- GullyArcAchievements.
- Future compliant payment module.

Consolidate components when justified by security and efficiency.

Implement:

- Role-based access control.
- Pausable operations.
- Reentrancy protection.
- Safe USDC transfers.
- EIP-712 or verified Merkle claims.
- Cross-chain replay protection.
- Signature expiry.
- Unique claim nonces.
- Duplicate claim prevention.
- Campaign budget enforcement.
- Secure treasury controls.
- Events and auditability.

Compile, test, deploy and verify authorized Arc Testnet contracts.

Publish actual contract addresses, ABIs, deployment hashes and explorer verification links.

Prepare independent Mainnet deployment manifests and scripts.

Never fabricate deployment or verification evidence.

## 9. DATABASE AND FAIR PLAY

Use Neon PostgreSQL Free Plan for eligible non-commercial development.

Complete:

- Persistent player profiles.
- Match records.
- Verified scores.
- Replay validation.
- Server-side anti-cheat.
- Tournament records.
- Leaderboards.
- Rewards and claims.
- Referrals.
- Achievements.
- Notifications.
- Transactions.
- Admin audit logs.

Implement database migrations, unique constraints, indexes and network-scoped records.

Never trust client-submitted scores.

Prevent duplicate matches, impossible scores, replay attacks and reward farming.

Do not use temporary filesystem storage as a persistent database.

If credentials are required, provide secure integration instructions and continue all independent tasks.

## 10. TOURNAMENTS, LEADERBOARDS AND REWARDS

Create genuine rankings:

- Global.
- Country-wise.
- India.
- State-wise.
- Optional community and district.
- Game-specific.
- Daily.
- Weekly.
- Monthly.
- Seasonal.
- All-time.
- Friends.

Implement free-entry tournaments, daily challenges, weekly championships and configurable seasonal competitions.

Include winner verification, tie-breaking rules, transparent results, reward allocation and claim deadlines.

Reward types:

- XP.
- Non-redeemable points.
- Achievement badges.
- Cosmetic unlocks.
- Testnet USDC.

Only activate USDC reward campaigns when genuinely funded.

Show actual vault balances, allocations, winners, claimable amounts and settlement receipts.

Never implement wagering, betting, paid-entry money games or player-funded prize pools.

Do not promise guaranteed monetary earnings or future airdrops.

## 11. MULTILINGUAL, VOICE AND TUTORIALS

Implement all languages specified in the master specification, targeting 35+ languages.

Prioritize complete English, Hindi and Hinglish.

Include Indian regional languages and international languages.

Support native scripts, Arabic and Urdu RTL layouts, automatic language detection, manual selection and persistent preferences.

Include:

- Spoken onboarding.
- Game instructions.
- Turn announcements.
- Score announcements.
- Victory and defeat messages.
- Music controls.
- Sound effects.
- Voice controls.
- Volume and speech speed.
- Captions.
- Text fallback.

Use free browser-supported voice technology.

Create interactive How to Play guides for every game.

Produce actual gameplay demo videos where recording tools are available.

Include wallet, network switching, USDC transfer, tournament, reward claim and PWA installation guides.

If video production is unavailable, provide interactive demonstrations, scripts and subtitles.

Do not invent video links.

## 12. FOUNDER BRANDING AND SOCIAL ACCOUNTS

Use Pawansatoshi as the founder identity.

GitHub:
https://github.com/pawansatoshi

X:
https://x.com/pawansatoshix

Import other owner-approved YouTube, Telegram, Discord and LinkedIn links from the master specification after validation.

Create editable social settings, founder page, footer links, community page, shareable game results, invitation links, banners and achievement cards.

Never invent profiles or partnerships.

## 13. OWNER REVENUE MODEL

Prepare future compliant revenue infrastructure for:

- Cosmetic skins.
- Avatar customization.
- Premium themes.
- Sponsorships.
- Sponsored arenas.
- Optional subscriptions.
- Educational licensing.
- B2B white-label services.
- Appropriate advertisements.
- Voluntary creator support.
- Compliant USDC digital-product payments.

Keep real commercial activation disabled until legal and hosting requirements are satisfied.

Purchases must not influence monetary prize eligibility or competitive fairness.

Create transparent revenue reporting, expenses, treasury receipts, refunds and CSV export.

Never represent Testnet transactions or hypothetical revenue as real earnings.

## 14. SECURE OWNER ADMINISTRATION

Create a private Android-friendly owner dashboard.

Include:

- Secure wallet-signature authentication.
- User management.
- Game management.
- Network-specific settings.
- Tournament scheduling.
- Reward budgets.
- Winner review.
- Anti-cheat monitoring.
- Treasury controls.
- Revenue reporting.
- Contract status.
- RPC monitoring.
- Social settings.
- Language management.
- Audit logs.
- Maintenance mode.
- Start reward distribution.
- Stop reward distribution.
- Emergency Halt.

Enforce server-side authorization and secure session management.

Require explicit owner wallet confirmation for sensitive transactions.

## 15. PWA, PERFORMANCE AND SECURITY

Make GullyArc installable on Android through supported browsers.

Implement offline practice, service worker, app manifest, original icons, safe caching, lazy loading and low-bandwidth optimization.

Apply security protections against XSS, CSRF, injection, broken authorization, signature replay, cross-network contamination, credential exposure and reward manipulation.

Run dependency scans, static analysis, unit tests, integration tests, end-to-end tests, contract tests and dual-network regression tests.

Do not disable security controls to bypass implementation blockers.

## 16. GITHUB AND PRODUCTION DEPLOYMENT

Use the existing repository:

https://github.com/pawansatoshi/gullyarc

Preserve the complete master specification and repository history.

Commit all source code, contracts, ABIs, database migrations, language files, assets, tests and documentation.

Maintain CHECKLIST.md, ROADMAP.md, README.md, NETWORKS.md, DEPLOYMENTS.md and SECURITY.md.

Configure genuine GitHub Actions CI.

Deploy through the existing authorized Vercel project.

Production:
https://gullyarc.vercel.app/

Ensure every future production deployment uses the permanent official domain.

Do not create duplicate projects.

Never commit credentials.

## 17. FINAL ACCEPTANCE CRITERIA

Do not declare completion until verified.

Required:

- All six games playable.
- Premium responsive UI.
- Working Testnet and Mainnet selector.
- Complete network isolation.
- Real Testnet wallet integration.
- Verified Testnet contracts.
- Actual supported USDC transfers.
- Persistent database.
- Genuine leaderboards.
- Free-entry tournaments.
- Verified rewards when funded.
- Multilingual support.
- Voice guidance.
- Interactive tutorials.
- Secure administration.
- PWA installation.
- GitHub source code.
- Passing tests.
- Permanent Vercel domain configuration.
- Working official production website.

Classify every feature as VERIFIED WORKING, IMPLEMENTED BUT UNVERIFIED, BLOCKED or NOT IMPLEMENTED.

Provide actual evidence and exact remaining blockers.

## 18. FINAL EXECUTION DIRECTIVE

Use the strongest available reasoning models for architecture, contracts and security, and the fastest reliable available models for implementation and testing.

Use eligible free-tier infrastructure. Never activate paid services automatically.

All six games and remaining engineering tasks are approved.

Do not repeatedly ask whether to implement the next game.

Do not stop merely because an unrelated task is blocked.

Continue all independent work within available permissions and execution limits.

Save progress persistently so development can resume without repeating completed work.

Ask for owner involvement only when essential authorization, secure credentials or wallet signatures are required.

No fake data.
No unnecessary rebuilding.
No duplicate Vercel projects.
No Testnet regression.
No unauthorized Mainnet transactions.

BUILD ALL SIX GAMES.
COMPLETE ALL 37 MASTER SPECIFICATION SECTIONS.
TEST, FIX, COMMIT, DEPLOY AND VERIFY.

FINAL WEBSITE:
https://gullyarc.vercel.app/

DELIVER GULLYARC V1.0.
