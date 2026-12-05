// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {VaultTestBase, MockUSDC} from "./GullyArcRewardVault.Base.t.sol";
import {GullyArcRewardVault} from "../GullyArcRewardVault.sol";

/// @dev Bounded action surface driven by the invariant fuzzer.
contract VaultHandler is Test {
    GullyArcRewardVault public vault;
    MockUSDC public usdc;
    address public owner;
    uint256 public signerPk;
    address[3] public actors;
    bytes32[4] public ids;

    mapping(bytes32 => uint256) public ghostClaimed;
    uint256 public ghostTotalClaimed;
    uint256 public ghostFunded;
    uint256 public ghostWithdrawn;
    uint256 public ghostDonated;
    uint256 public successfulClaims;

    constructor(GullyArcRewardVault v, MockUSDC u, address owner_, uint256 signerPk_, address[3] memory actors_) {
        vault = v;
        usdc = u;
        owner = owner_;
        signerPk = signerPk_;
        actors = actors_;
        for (uint256 i; i < 4; i++) {
            ids[i] = keccak256(abi.encode("campaign", i));
        }
    }

    function fund(uint256 amount) external {
        amount = bound(amount, 1, 100_000e6);
        usdc.mint(owner, amount);
        vm.startPrank(owner);
        usdc.approve(address(vault), amount);
        vault.fund(amount);
        vm.stopPrank();
        ghostFunded += amount;
    }

    function donate(uint256 amount) external {
        amount = bound(amount, 1, 10_000e6);
        usdc.mint(address(vault), amount);
        ghostDonated += amount;
    }

    function createCampaign(uint256 idSeed, uint256 budget) external {
        budget = bound(budget, 1, 50_000e6);
        vm.prank(owner);
        try vault.createCampaign(ids[idSeed % 4], uint128(budget), uint64(block.timestamp + 365 days), bytes32(0)) {}
        catch {}
    }

    function claim(uint256 actorSeed, uint256 idSeed, uint256 amount, uint256 nonce) external {
        address who = actors[actorSeed % 3];
        bytes32 id = ids[idSeed % 4];
        amount = bound(amount, 1, 60_000e6); // may exceed budget on purpose
        nonce = bound(nonce, 0, 3); // small space so duplicates occur
        uint64 exp = uint64(block.timestamp + 1 days);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, vault.hashClaim(id, who, uint128(amount), nonce, exp));
        vm.prank(who);
        try vault.claim(id, uint128(amount), nonce, exp, abi.encodePacked(r, s, v)) {
            ghostClaimed[id] += amount;
            ghostTotalClaimed += amount;
            successfulClaims++;
        } catch {}
    }

    function closeCampaign(uint256 idSeed) external {
        vm.prank(owner);
        try vault.closeCampaign(ids[idSeed % 4]) {} catch {}
    }

    function withdrawUnreserved(uint256 amount) external {
        uint256 avail = vault.availableBalance();
        if (avail == 0) return;
        amount = bound(amount, 1, avail);
        vm.prank(owner);
        vault.withdrawUnreserved(amount);
        ghostWithdrawn += amount;
    }

    function togglePause(bool p) external {
        vm.startPrank(owner);
        if (p && !vault.paused()) vault.pause();
        else if (!p && vault.paused()) vault.unpause();
        vm.stopPrank();
    }

    function warp(uint256 dt) external {
        skip(bound(dt, 0, 2 days));
    }
}

contract VaultInvariantTest is VaultTestBase {
    VaultHandler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new VaultHandler(vault, usdc, owner, signerPk, [alice, bob, stranger]);
        targetContract(address(handler));
    }

    /// totalReserved never exceeds the real USDC balance (so availableBalance never underflows).
    function invariant_ReservedCoveredByBalance() public view {
        assertLe(vault.totalReserved(), usdc.balanceOf(address(vault)));
        vault.availableBalance();
    }

    /// Per-campaign: claimed <= budget, claimed matches ghost sum; totalReserved == sum of active remaining.
    function invariant_ClaimsWithinBudgetAndReservationConsistent() public view {
        uint256 reservedExpected;
        uint256 sumClaimed;
        for (uint256 i; i < 4; i++) {
            bytes32 id = handler.ids(i);
            GullyArcRewardVault.Campaign memory c = vault.campaignOf(id);
            assertLe(c.claimed, c.budget);
            assertEq(c.claimed, handler.ghostClaimed(id));
            sumClaimed += c.claimed;
            if (c.status == GullyArcRewardVault.CampaignStatus.Active) {
                reservedExpected += uint256(c.budget) - c.claimed;
            }
        }
        assertEq(vault.totalReserved(), reservedExpected);
        assertEq(sumClaimed, handler.ghostTotalClaimed());
    }

    /// Token conservation: vault balance = funded + donated - claimed - withdrawn.
    function invariant_BalanceConservation() public view {
        assertEq(
            usdc.balanceOf(address(vault)),
            handler.ghostFunded() + handler.ghostDonated() - handler.ghostTotalClaimed() - handler.ghostWithdrawn()
        );
    }
}
