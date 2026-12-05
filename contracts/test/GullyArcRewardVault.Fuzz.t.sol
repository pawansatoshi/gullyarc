// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {VaultTestBase} from "./GullyArcRewardVault.Base.t.sol";
import {GullyArcRewardVault} from "../GullyArcRewardVault.sol";

contract VaultFuzzTest is VaultTestBase {
    uint128 internal constant MAX = type(uint96).max;

    function testFuzz_CreateCampaignAccounting(uint256 funded, uint128 b1, uint128 b2) public {
        funded = bound(funded, 1, MAX);
        b1 = uint128(bound(b1, 1, MAX));
        b2 = uint128(bound(b2, 1, MAX));
        _fund(funded);

        vm.prank(owner);
        if (b1 > funded) {
            vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, funded, b1));
            vault.createCampaign(CID, b1, DEADLINE, META);
            assertEq(vault.totalReserved(), 0);
            return;
        }
        vault.createCampaign(CID, b1, DEADLINE, META);
        assertEq(vault.totalReserved(), b1);
        assertEq(vault.availableBalance(), funded - b1);

        vm.prank(owner);
        if (uint256(b2) > funded - b1) {
            vm.expectRevert(
                abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, funded - b1, b2)
            );
            vault.createCampaign(CID2, b2, DEADLINE, META);
            assertEq(vault.totalReserved(), b1);
        } else {
            vault.createCampaign(CID2, b2, DEADLINE, META);
            assertEq(vault.totalReserved(), uint256(b1) + b2);
            assertEq(vault.availableBalance(), funded - b1 - b2);
        }
        assertLe(vault.totalReserved(), usdc.balanceOf(address(vault)));
    }

    function testFuzz_ClaimAccounting(uint128 budget, uint128 a1, uint128 a2, uint256 n1, uint256 n2, uint96 extra)
        public
    {
        budget = uint128(bound(budget, 1, MAX));
        a1 = uint128(bound(a1, 1, budget));
        _fund(uint256(budget) + extra);
        _create(CID, budget);

        _claimAs(alice, CID, a1, n1);
        assertEq(vault.campaignOf(CID).claimed, a1);
        assertEq(vault.totalReserved(), budget - a1);
        assertEq(usdc.balanceOf(alice), a1);
        assertEq(usdc.balanceOf(address(vault)), uint256(budget) + extra - a1);
        assertEq(vault.availableBalance(), extra);

        a2 = uint128(bound(a2, 1, MAX));
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, bob, a2, n2, exp);
        vm.prank(bob);
        if (uint256(a1) + a2 > budget) {
            vm.expectRevert(GullyArcRewardVault.BudgetExceeded.selector);
            vault.claim(CID, a2, n2, exp, sig);
            assertEq(vault.campaignOf(CID).claimed, a1);
        } else {
            vault.claim(CID, a2, n2, exp, sig);
            assertEq(vault.campaignOf(CID).claimed, uint256(a1) + a2);
            assertEq(vault.totalReserved(), budget - a1 - a2);
        }
        assertLe(vault.campaignOf(CID).claimed, budget);
        assertEq(vault.availableBalance(), extra); // claims never eat unreserved funds
    }

    function testFuzz_CloseReleasesExactlyUnclaimed(uint128 budget, uint128 claimed) public {
        budget = uint128(bound(budget, 1, MAX));
        claimed = uint128(bound(claimed, 1, budget));
        _fund(uint256(budget) * 2);
        _create(CID, budget);
        _create(CID2, budget);
        _claimAs(alice, CID, claimed, 0);

        vm.prank(owner);
        vault.closeCampaign(CID);
        assertEq(vault.totalReserved(), budget); // only CID2 remains reserved
        assertEq(vault.availableBalance(), uint256(budget) - claimed);
    }

    function testFuzz_WithdrawUnreservedNeverTouchesReserved(uint128 budget, uint96 extra, uint256 amount) public {
        budget = uint128(bound(budget, 1, MAX));
        _fund(uint256(budget) + extra);
        _create(CID, budget);
        amount = bound(amount, 1, uint256(MAX) * 2);

        uint256 reservedBefore = vault.totalReserved();
        vm.prank(owner);
        if (amount > extra) {
            vm.expectRevert(
                abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, uint256(extra), amount)
            );
            vault.withdrawUnreserved(amount);
        } else {
            vault.withdrawUnreserved(amount);
            assertEq(usdc.balanceOf(treasury), amount);
        }
        assertEq(vault.totalReserved(), reservedBefore);
        assertGe(usdc.balanceOf(address(vault)), budget); // reserved funds intact
        assertEq(vault.availableBalance(), usdc.balanceOf(address(vault)) - vault.totalReserved());
    }

    /// @dev Random mix of operations never lets reserved exceed the balance (availableBalance never underflows).
    function testFuzz_AvailableBalanceNeverUnderflows(uint8[12] memory ops, uint64[12] memory vals) public {
        _fund(50_000e6);
        uint256 nonce;
        uint256 created;
        for (uint256 i; i < 12; i++) {
            uint256 v = bound(vals[i], 1, 20_000e6);
            uint256 op = ops[i] % 5;
            if (op == 0) {
                // try create
                bytes32 id = keccak256(abi.encode("c", created));
                vm.prank(owner);
                try vault.createCampaign(id, uint128(v), DEADLINE, META) {
                    created++;
                } catch {}
            } else if (op == 1 && created > 0) {
                bytes32 id = keccak256(abi.encode("c", created - 1));
                uint128 amt = uint128(bound(v, 1, 20_000e6));
                uint64 exp = _expiry();
                bytes memory sig = _sign(vault, signerPk, id, alice, amt, nonce, exp);
                vm.prank(alice);
                try vault.claim(id, amt, nonce, exp, sig) {} catch {}
                nonce++;
            } else if (op == 2 && created > 0) {
                vm.prank(owner);
                try vault.closeCampaign(keccak256(abi.encode("c", (v % created)))) {} catch {}
            } else if (op == 3) {
                vm.prank(owner);
                try vault.withdrawUnreserved(v) {} catch {}
            } else if (op == 4) {
                usdc.mint(address(vault), v); // donation
            }
            assertLe(vault.totalReserved(), usdc.balanceOf(address(vault)));
            vault.availableBalance(); // must not revert
        }
    }

    function testFuzz_NonceUniquePerCampaignRecipient(uint256 nonce, uint128 amt) public {
        amt = uint128(bound(amt, 1, BUDGET / 2));
        _fundAndCreate(CID, BUDGET);
        _claimAs(alice, CID, amt, nonce);
        assertTrue(vault.isClaimed(CID, alice, nonce));
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, amt, nonce, exp);
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                GullyArcRewardVault.AlreadyClaimed.selector, keccak256(abi.encode(CID, alice, nonce))
            )
        );
        vault.claim(CID, amt, nonce, exp, sig);
        // another recipient may use the same nonce
        _claimAs(bob, CID, amt, nonce);
        assertEq(vault.campaignOf(CID).claimed, uint256(amt) * 2);
    }

    function testFuzz_ExpiryAndDeadlineBoundaries(uint64 expiry, uint64 warpTo) public {
        _fundAndCreate(CID, BUDGET);
        warpTo = uint64(bound(warpTo, T0, T0 + 60 days));
        expiry = uint64(bound(expiry, T0, T0 + 60 days));
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, expiry);
        vm.warp(warpTo);
        vm.prank(alice);
        if (warpTo > DEADLINE || warpTo > expiry) {
            vm.expectRevert(GullyArcRewardVault.ClaimExpired.selector);
        }
        vault.claim(CID, 1e6, 0, expiry, sig);
    }
}
