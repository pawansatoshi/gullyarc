# Networks

GullyArc is one app with two isolated network adapters (`src/config/networks.ts`, adapter version 1). Every network-dependent read, cache key, history key and contract lookup carries the chain id.

## Arc Testnet (verified)

Verification date: 2026-12-05. Sources: `https://docs.arc.io/arc/references/rpc-endpoints.md`, live JSON-RPC probes, `https://explorer.testnet.arc.io/api/v2/*`.

| Item | Value | Evidence |
| --- | --- | --- |
| Chain ID | 5042002 (`0x4cef52`) | `eth_chainId` returned `0x4cef52` on all four endpoints below |
| Primary RPC (Circle) | https://rpc.testnet.arc.io | 200 OK, ~50-85 ms from the build sandbox, open CORS |
| QuickNode | https://rpc.quicknode.testnet.arc.io | chain id match, ~80-120 ms |
| dRPC | https://rpc.drpc.testnet.arc.io | chain id match, ~200-240 ms |
| Blockdaemon | https://rpc.blockdaemon.testnet.arc.io | chain id match, ~450 ms (gzip response) |
| Head block at probe time | `0x482c472` (75,678,834) | `eth_blockNumber` |
| Explorer | https://explorer.testnet.arc.io | Blockscout API v2 reachable, CORS `*` |
| Faucet | https://faucet.circle.com/ | official, linked from the wallet screen |
| USDC (ERC-20) | `0x3600000000000000000000000000000000000000`, 6 decimals | `eth_getCode` returned proxy bytecode, `decimals()` returned 6 |
| Native gas | USDC, 18 decimals | docs `evm-differences` |
| Min fee | `maxFeePerGas` floor 20 gwei | docs; transfer estimates floor at 20 gwei |

Latency varies by time and location. The fastest provider is re-measured in the browser at load, on network switch and every 60 seconds while the tab is visible. Endpoints that answer a different chain id, or whose head block lags the best endpoint by more than 30 blocks, are excluded.

Native and ERC-20 views are one pool of money. GullyArc shows a single USDC balance (ERC-20 view), converts only by exactly 10^12 with integer math (`src/lib/money.ts`), and never adds the two views.

## Arc Mainnet (NOT configured yet)

No Mainnet value is present in the code. Mainnet is added only after the owner confirms the mainnet disclaimer and the activation checklist in `CHECKLIST.md` (section 36). Until then, selecting Mainnet shows an explicit "unavailable" state, no balances or history, and never falls back to Testnet data.

## Isolation rules implemented

- History keys: `chainId:account:txHash:logIndex`.
- RPC pools are per chain; a pool refuses wrong-chain endpoints and never fails over across chains.
- Switching the selector bumps a generation counter, clears balance/history state, and drops stale responses.
- The wallet is asked to switch (and add the chain if missing) through its own prompt; the wallet's actual `eth_chainId` is re-read and shown separately.
- Writes re-read the wallet chain id and account immediately before sending.
