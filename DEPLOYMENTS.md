# Deployments

| Chain | Contract | Address | Tx | Verified |
| --- | --- | --- | --- | --- |
| Arc Testnet (5042002) | GullyArcRewardVault | not deployed | n/a | no |
| Arc Testnet (5042002) | GullyArcRegistry | not deployed | n/a | no |
| Arc Mainnet (5042) | all | not configured, not deployed | n/a | no |

## Why nothing is deployed yet

Both contracts take an `owner` and a `treasury`. These must be wallets you control. Arc Studio's shared testnet deployer is not your wallet and you cannot withdraw from it, so using it as owner would leave the vault ownerless in practice. Provide your own Arc Testnet address (and a separate address for the reward signer) and the contracts can be deployed and their addresses written to `deployments/5042002.json`.

## Constructor arguments

- `GullyArcRewardVault(usdc, owner, rewardSigner, treasury)`: usdc = `0x3600000000000000000000000000000000000000`.
- `GullyArcRegistry(owner, resultsSigner)`.

## Mainnet

Not configured. Requires the activation checklist in `CHECKLIST.md` section 36, owner-controlled signing outside Arc Studio, and independent review.
