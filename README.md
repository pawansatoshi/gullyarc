# GullyArc

Free-to-play traditional Indian street games on Arc. Indian Roots. Global Gaming. (अपनी गली, अपना खेल।) By Pawansatoshi.

Built with [Arc Studio](https://studio.arc.io)

Status: early prototype. Kanche (marbles) is playable as a guest with no wallet. Arc Testnet wallet reads, USDC transfers and history are implemented. Arc Mainnet is not configured yet. See `CHECKLIST.md` for an honest per-requirement status.

## What you can do today

- Play Kanche: five-shot challenge, versus a labeled computer bot, or local two-player. Scores are unranked.
- Switch between Testnet (left) and Mainnet (right). Mainnet shows an explicit "unavailable" state until it is configured.
- Connect a browser wallet, see your single USDC balance, send and receive USDC on Arc Testnet, and view USDC transfer history.
- Use English, Hindi or Hinglish, voice guidance where your device has a voice, dark/light, high contrast, large text and reduced motion.

## Tech stack

Vite, React, TypeScript, Tailwind CSS, viem, Foundry (Solidity 0.8.28, OpenZeppelin 5.1), Vitest.

## Development

Prerequisites: Bun, Foundry (for contracts).

```
bun install
bun run dev        # http://localhost:5173
bun run check      # lint + typecheck + unit and UI tests
bun run build      # production build to dist/
forge test         # contract tests
```

### Environment variables

The web app reads none. Planned server features list their names in `.env.example` (database URL, reward signer, session secret). Never commit values.

## Documentation

`CHECKLIST.md` (status per requirement), `NETWORKS.md` (verified network facts), `ARCHITECTURE.md`, `SMART_CONTRACTS.md`, `DEPLOYMENTS.md`, `GAME_RULES.md`, `SECURITY.md`, `ROADMAP.md`, `CHANGELOG.md`, and the full spec in `GULLYARC_MASTER_SPECIFICATION.txt`.

GullyArc is an independent project and is not endorsed by Circle or Arc. Testnet USDC has no real value.
