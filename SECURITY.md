# Security

## Reporting

Open an issue at https://github.com/pawansatoshi/gullyarc/issues (do not post secrets). For sensitive reports, contact the founder through the confirmed X account listed in the app.

## What is in place

- No private keys, seed phrases or signing keys are requested, stored or logged. Wallet signing happens in the user's wallet.
- Writes revalidate the wallet's chain id and account immediately before sending.
- RPC pool refuses wrong-chain endpoints, never fails over across chains and refuses state-changing methods.
- Security headers and a CSP in `vercel.json` (connect-src lists only the verified Testnet endpoints and explorer).
- Service worker caches only same-origin static assets, never API, RPC, wallet or admin traffic.
- Contracts: two-step ownership, pausing, reentrancy guard, safe token transfers, EIP-712 claims bound to chain id and contract, duplicate-claim prevention. See `SMART_CONTRACTS.md`.
- `.env` and credential files are git-ignored. `.env.example` has names only.

## Not in place yet

Backend authorization, CSRF and session handling (no backend exists), rate limiting, admin authentication, database least-privilege, dependency scanning in CI, an independent audit. Real-value features stay disabled until these are done and reviewed.

## Incident response (current scope)

Static app: roll back the Vercel deployment to the previous build. Contracts: none deployed yet. When deployed, the owner can pause the vault; pausing is an onchain transaction and must be confirmed by receipt before it is reported as done.
