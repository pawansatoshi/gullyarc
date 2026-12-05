# Architecture

One repository, one deployment, one shared UI and game engine. Network-specific code sits behind a versioned adapter.

```
src/config/        typed network registry (testnet verified; mainnet intentionally absent)
src/chain/         RpcPool (same-chain health, latency ranking, failover, dedup), viem client factory
src/network/       selected-network state, generation counter, RPC status hook
src/wallet/        EIP-6963 discovery, EIP-3326/3085 switch+add, USDC balance, review-then-send
src/history/       chainId:account:hash keyed history, explorer merge
src/games/kanche/  pure deterministic engine (+ replay, bot) and canvas UI
src/i18n/          typed keys, English fallback, coverage + critical-key tests
contracts/         GullyArcRewardVault, GullyArcRegistry, Foundry tests
deployments/       one manifest per chain id
```

## Isolation model

- Every network-dependent object carries the chain id: RPC pool, public client, history key, deployment manifest.
- Switching the selector increments a generation counter. Async work captures it and drops stale results. Balance and history state is cleared on switch.
- Writes never go through the RPC pool. The user's wallet signs and broadcasts. Immediately before a write, the wallet's chain id and account are re-read and compared.
- Mainnet is absent from the registry, so every Mainnet lookup is `undefined` and renders "unavailable". Nothing falls back to Testnet.
- Not built yet (needs a backend and database): server-side chain validation on every API call, chain-scoped composite keys, ranked matches with immutable chain context.

## Game engine

`engine.ts` is pure and framework-free: seeded RNG, fixed 1/240 s step, quantized inputs (angle in 1/1024 turns, power 1..100). The same seed and shot list produce the same match in the same JS engine, which a server validator can replay. Cross-engine bit-exactness of trig functions is not guaranteed, so validation should run on one runtime.

## Why Vite instead of Next.js

The spec suggested evaluating Next.js. This workspace runs Vite, the app is a client app with no server rendering needs yet, and Vercel hosts Vite output directly. Server features (database, signing, admin) will be Vercel serverless functions under `api/`; no persistent WebSocket server is assumed.
