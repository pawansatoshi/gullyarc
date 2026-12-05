# Smart contracts

Solidity 0.8.28, EVM `cancun`, OpenZeppelin 5.1.0, no upgradeability. The suggested five-module layout was consolidated into two auditable contracts.

## GullyArcRewardVault

Sponsor-funded USDC (6-decimal ERC-20) rewards only. No entry fees, deposits or player-funded pools.

- Roles: `owner` (Ownable2Step, renounce disabled), `rewardSigner` (signs claims), `treasury` (only withdrawal destination), `funders` allowlist.
- `createCampaign` requires the vault to already hold enough unreserved USDC, so an unfunded reward can never become claimable.
- `claim`: recipient is always `msg.sender`. EIP-712 `Claim(campaignId, recipient, amount, nonce, expiry)`; the domain binds chain id and the vault address. One claim per (campaign, recipient, nonce). Budget capped per campaign. Checks-effects-interactions plus reentrancy guard.
- `closeCampaign` (owner) disables claims and releases the unclaimed reservation. This means reservations are revocable by the owner, not irrevocable player entitlements.
- `withdrawUnreserved` sends only to `treasury` and only above `totalReserved`.
- `pause` stops claims and campaign creation, not funding, closing or withdrawal of unreserved funds.

## GullyArcRegistry

Games, immutable increasing rules-version hashes, free-entry tournaments, and one-time result commitments (Merkle root + replay bundle hash) by `resultsSigner` after the tournament ends. `verifyResult` checks a Merkle proof. No personal data and no gameplay movement are stored.

## Evidence

- `forge test`: 151 passed, 0 failed (7 suites): happy paths, all revert paths, events, fuzz (512 runs), invariants (128 runs, depth 64), signature replay across a second vault and across `vm.chainId`, Ownable2Step handover.
- Automated review: no material findings. Slither (High/Medium/Low filter): only block-timestamp comparisons, which are the intended deadline checks.
- Known note: `availableBalance()` would panic if the vault's USDC balance fell below `totalReserved` (needs an external loss such as a token blocklist). `claim` and `closeCampaign` do not call it, so they stay usable.
- Not done: independent third-party audit, behavior against the real USDC predeploy on a fork, deployment.

## Not built (deliberately deferred)

Achievements (non-transferable) and the disabled checkout module. Add only when their features exist.
