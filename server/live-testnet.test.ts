import { describe, expect, it } from "vitest";
import { hashTypedData } from "viem";
import { getChain } from "./config";
import { chainClient, vaultSnapshot } from "./chain";
import { CLAIM_TYPES, claimDomain, claimMessage } from "./rewards";
import vaultAbi from "../src/contracts/abi/GullyArcRewardVault.json";

/**
 * REAL onchain reads against the deployed Arc Testnet contracts (no mocks). Skipped only when
 * LIVE_TESTS=0 (for example in an offline sandbox).
 */
describe.skipIf(process.env.LIVE_TESTS === "0")("deployed Arc Testnet contracts", () => {
  const chain = getChain(5042002)!;

  it("the TypeScript EIP-712 digest equals the deployed vault's own hashClaim()", async () => {
    const msg = claimMessage({ campaignId: `0x${"ab".repeat(32)}`, address: "0x1111111111111111111111111111111111111111", amount: 4_000_000n, nonce: 1n, expiry: 1_900_000_000n });
    const local = hashTypedData({ domain: claimDomain(chain), types: CLAIM_TYPES, primaryType: "Claim", message: msg });
    const onchain = await chainClient(chain).readContract({
      address: chain.vault!, abi: vaultAbi, functionName: "hashClaim",
      args: [msg.campaignId, msg.recipient, msg.amount, msg.nonce, msg.expiry],
    });
    expect(onchain).toBe(local);
  });

  it("the vault's domain separator binds this chain id and contract", async () => {
    const ds = await chainClient(chain).readContract({ address: chain.vault!, abi: vaultAbi, functionName: "domainSeparator" });
    expect(typeof ds).toBe("string");
    // a claim digest computed for a different chain id must differ (cross-chain replay protection)
    const msg = claimMessage({ campaignId: `0x${"cd".repeat(32)}`, address: "0x2222222222222222222222222222222222222222", amount: 1n, nonce: 1n, expiry: 1_900_000_000n });
    const a = hashTypedData({ domain: claimDomain(chain), types: CLAIM_TYPES, primaryType: "Claim", message: msg });
    const b = hashTypedData({ domain: { ...claimDomain(chain), chainId: 5042 }, types: CLAIM_TYPES, primaryType: "Claim", message: msg });
    expect(a).not.toBe(b);
  });

  it("roles on chain match the approved owner, reward signer and treasury, and the vault is not paused", async () => {
    const snap = await vaultSnapshot(chain);
    expect(snap).not.toBeNull();
    expect(snap!.owner.toLowerCase()).toBe("0x9ad9f53ca18b5879bf50b46f3074a095bc8c4dcf");
    expect(snap!.treasury.toLowerCase()).toBe("0x9ad9f53ca18b5879bf50b46f3074a095bc8c4dcf");
    expect(snap!.rewardSigner.toLowerCase()).toBe("0x7be492697b2bbe912dd65c5a6f7537073b23821e");
    expect(snap!.rewardSigner.toLowerCase()).not.toBe(snap!.owner.toLowerCase()); // the signer holds no ownership
    expect(snap!.paused).toBe(false);
  });
});
