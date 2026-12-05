// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {stdError} from "forge-std/StdError.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {VaultTestBase} from "./GullyArcRewardVault.Base.t.sol";
import {GullyArcRewardVault} from "../GullyArcRewardVault.sol";

contract VaultCampaignTest is VaultTestBase {
    // ---------------------------------------------------------------- createCampaign
    function test_CreateCampaignReservesBudget() public {
        _fund(1_500e6);
        vm.expectEmit(true, false, false, true, address(vault));
        emit GullyArcRewardVault.CampaignCreated(CID, BUDGET, DEADLINE, META);
        _create(CID, BUDGET);

        GullyArcRewardVault.Campaign memory c = vault.campaignOf(CID);
        assertEq(c.budget, BUDGET);
        assertEq(c.claimed, 0);
        assertEq(c.claimDeadline, DEADLINE);
        assertEq(uint8(c.status), uint8(GullyArcRewardVault.CampaignStatus.Active));
        assertEq(c.metadataHash, META);
        assertEq(vault.totalReserved(), BUDGET);
        assertEq(vault.availableBalance(), 500e6);
    }

    function test_CreateCampaignExactlyAllAvailable() public {
        _fund(BUDGET);
        _create(CID, BUDGET);
        assertEq(vault.availableBalance(), 0);
    }

    function test_RevertCreateCampaignUnfunded() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, 0, BUDGET));
        vault.createCampaign(CID, BUDGET, DEADLINE, META);
    }

    function test_RevertCreateCampaignPartiallyFunded() public {
        _fund(BUDGET - 1);
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, BUDGET - 1, BUDGET)
        );
        vault.createCampaign(CID, BUDGET, DEADLINE, META);
    }

    function test_RevertSecondCampaignCannotReuseReservedFunds() public {
        _fundAndCreate(CID, BUDGET);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, 0, 1));
        vault.createCampaign(CID2, 1, DEADLINE, META);
    }

    function test_RevertCreateCampaignDuplicateId() public {
        _fundAndCreate(CID, BUDGET);
        _fund(BUDGET);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.CampaignAlreadyExists.selector, CID));
        vault.createCampaign(CID, BUDGET, DEADLINE, META);
    }

    function test_RevertCreateCampaignReuseClosedId() public {
        _fundAndCreate(CID, BUDGET);
        vm.prank(owner);
        vault.closeCampaign(CID);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.CampaignAlreadyExists.selector, CID));
        vault.createCampaign(CID, 1, DEADLINE, META);
    }

    function test_RevertCreateCampaignZeroBudget() public {
        _fund(BUDGET);
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.ZeroAmount.selector);
        vault.createCampaign(CID, 0, DEADLINE, META);
    }

    function test_RevertCreateCampaignDeadlineNotFuture() public {
        _fund(BUDGET);
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.InvalidDeadline.selector);
        vault.createCampaign(CID, BUDGET, uint64(block.timestamp), META);
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.InvalidDeadline.selector);
        vault.createCampaign(CID, BUDGET, uint64(block.timestamp - 1), META);
        // one second in the future is fine
        vm.prank(owner);
        vault.createCampaign(CID, BUDGET, uint64(block.timestamp + 1), META);
    }

    function test_RevertCreateCampaignNonOwner() public {
        _fund(BUDGET);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.createCampaign(CID, BUDGET, DEADLINE, META);
    }

    function test_RevertCreateCampaignWhilePaused() public {
        _fund(BUDGET);
        vm.startPrank(owner);
        vault.pause();
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.createCampaign(CID, BUDGET, DEADLINE, META);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------- claim
    function test_ClaimHappyPath() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 300e6, 7, exp);

        vm.expectEmit(true, true, false, true, address(vault));
        emit GullyArcRewardVault.Claimed(CID, alice, 300e6, 7);
        vm.prank(alice);
        vault.claim(CID, 300e6, 7, exp, sig);

        assertEq(usdc.balanceOf(alice), 300e6);
        assertEq(vault.campaignOf(CID).claimed, 300e6);
        assertEq(vault.totalReserved(), BUDGET - 300e6);
        assertEq(usdc.balanceOf(address(vault)), BUDGET - 300e6);
        assertTrue(vault.isClaimed(CID, alice, 7));
        assertFalse(vault.isClaimed(CID, alice, 8));
        assertFalse(vault.isClaimed(CID, bob, 7));
    }

    function test_ClaimFullBudgetExactly() public {
        _fundAndCreate(CID, BUDGET);
        _claimAs(alice, CID, BUDGET, 0);
        assertEq(vault.totalReserved(), 0);
        assertEq(usdc.balanceOf(address(vault)), 0);
    }

    function test_SameNonceDifferentRecipientsAndCampaignsAreIndependent() public {
        _fund(2 * BUDGET);
        _create(CID, BUDGET);
        _create(CID2, BUDGET);
        _claimAs(alice, CID, 1e6, 1);
        _claimAs(bob, CID, 1e6, 1); // different recipient, same nonce
        _claimAs(alice, CID2, 1e6, 1); // different campaign, same nonce
        assertEq(usdc.balanceOf(alice), 2e6);
        assertEq(usdc.balanceOf(bob), 1e6);
    }

    function test_RevertClaimDuplicateNonce() public {
        _fundAndCreate(CID, BUDGET);
        _claimAs(alice, CID, 10e6, 1);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 10e6, 1, exp);
        bytes32 claimId = keccak256(abi.encode(CID, alice, uint256(1)));
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.AlreadyClaimed.selector, claimId));
        vault.claim(CID, 10e6, 1, exp, sig);
    }

    function test_RevertClaimOverBudget() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, BUDGET + 1, 0, exp);
        vm.prank(alice);
        vm.expectRevert(GullyArcRewardVault.BudgetExceeded.selector);
        vault.claim(CID, BUDGET + 1, 0, exp, sig);
    }

    function test_RevertClaimCumulativeOverBudget() public {
        _fundAndCreate(CID, BUDGET);
        _claimAs(alice, CID, BUDGET - 10e6, 0);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, bob, 11e6, 0, exp);
        vm.prank(bob);
        vm.expectRevert(GullyArcRewardVault.BudgetExceeded.selector);
        vault.claim(CID, 11e6, 0, exp, sig);
    }

    function test_RevertClaimOverBudgetCannotDrainOtherCampaign() public {
        _fund(2 * BUDGET);
        _create(CID, BUDGET);
        _create(CID2, BUDGET);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, BUDGET + 1, 0, exp);
        vm.prank(alice);
        vm.expectRevert(GullyArcRewardVault.BudgetExceeded.selector);
        vault.claim(CID, BUDGET + 1, 0, exp, sig);
    }

    function test_RevertClaimZeroAmount() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 0, 0, exp);
        vm.prank(alice);
        vm.expectRevert(GullyArcRewardVault.ZeroAmount.selector);
        vault.claim(CID, 0, 0, exp, sig);
    }

    function test_RevertClaimUnknownCampaign() public {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1, 0, exp);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.CampaignNotActive.selector, CID));
        vault.claim(CID, 1, 0, exp, sig);
    }

    function test_RevertClaimAfterClose() public {
        _fundAndCreate(CID, BUDGET);
        vm.prank(owner);
        vault.closeCampaign(CID);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.CampaignNotActive.selector, CID));
        vault.claim(CID, 1e6, 0, exp, sig);
    }

    function test_RevertClaimWhilePaused() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(owner);
        vault.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.claim(CID, 1e6, 0, exp, sig);

        // resumes after unpause, same signature still valid
        vm.prank(owner);
        vault.unpause();
        vm.prank(alice);
        vault.claim(CID, 1e6, 0, exp, sig);
        assertEq(usdc.balanceOf(alice), 1e6);
    }

    function test_RevertClaimSignatureExpired() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = uint64(block.timestamp + 100);
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.warp(exp + 1);
        vm.prank(alice);
        vm.expectRevert(GullyArcRewardVault.ClaimExpired.selector);
        vault.claim(CID, 1e6, 0, exp, sig);
    }

    function test_ClaimAtExactExpiryAllowed() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = uint64(block.timestamp + 100);
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.warp(exp);
        vm.prank(alice);
        vault.claim(CID, 1e6, 0, exp, sig);
        assertEq(usdc.balanceOf(alice), 1e6);
    }

    function test_RevertClaimAfterCampaignDeadline() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = uint64(DEADLINE + 10 days); // signature outlives campaign
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.warp(uint256(DEADLINE) + 1);
        vm.prank(alice);
        vm.expectRevert(GullyArcRewardVault.ClaimExpired.selector);
        vault.claim(CID, 1e6, 0, exp, sig);
    }

    function test_ClaimAtExactCampaignDeadlineAllowed() public {
        _fundAndCreate(CID, BUDGET);
        uint64 exp = uint64(DEADLINE + 10 days);
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.warp(DEADLINE);
        vm.prank(alice);
        vault.claim(CID, 1e6, 0, exp, sig);
        assertEq(usdc.balanceOf(alice), 1e6);
    }

    // ---------------------------------------------------------------- closeCampaign
    function test_CloseCampaignReleasesUnclaimedOnly() public {
        _fundAndCreate(CID, BUDGET);
        _claimAs(alice, CID, 400e6, 0);

        vm.expectEmit(true, false, false, true, address(vault));
        emit GullyArcRewardVault.CampaignClosed(CID, 600e6);
        vm.prank(owner);
        vault.closeCampaign(CID);

        assertEq(uint8(vault.campaignOf(CID).status), uint8(GullyArcRewardVault.CampaignStatus.Closed));
        assertEq(vault.totalReserved(), 0);
        assertEq(vault.availableBalance(), 600e6);
        assertEq(usdc.balanceOf(alice), 400e6); // claimed funds stay with alice
    }

    function test_CloseCampaignWhilePausedAllowed() public {
        _fundAndCreate(CID, BUDGET);
        vm.startPrank(owner);
        vault.pause();
        vault.closeCampaign(CID);
        vm.stopPrank();
        assertEq(vault.totalReserved(), 0);
    }

    function test_CloseOnlyReleasesOwnCampaign() public {
        _fund(2 * BUDGET);
        _create(CID, BUDGET);
        _create(CID2, BUDGET);
        vm.prank(owner);
        vault.closeCampaign(CID);
        assertEq(vault.totalReserved(), BUDGET);
        assertEq(vault.availableBalance(), BUDGET);
    }

    function test_RevertCloseTwice() public {
        _fundAndCreate(CID, BUDGET);
        vm.startPrank(owner);
        vault.closeCampaign(CID);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.CampaignNotActive.selector, CID));
        vault.closeCampaign(CID);
        vm.stopPrank();
    }

    function test_RevertCloseUnknown() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.CampaignNotActive.selector, CID));
        vault.closeCampaign(CID);
    }

    function test_RevertCloseNonOwner() public {
        _fundAndCreate(CID, BUDGET);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.closeCampaign(CID);
    }

    // ---------------------------------------------------------------- withdrawUnreserved
    function test_WithdrawUnreservedToTreasuryOnly() public {
        _fund(1_500e6);
        _create(CID, BUDGET);

        vm.expectEmit(true, false, false, true, address(vault));
        emit GullyArcRewardVault.UnreservedWithdrawn(treasury, 500e6);
        vm.prank(owner);
        vault.withdrawUnreserved(500e6);

        assertEq(usdc.balanceOf(treasury), 500e6);
        assertEq(usdc.balanceOf(owner), 0);
        assertEq(usdc.balanceOf(address(vault)), BUDGET);
        assertEq(vault.totalReserved(), BUDGET);
        assertEq(vault.availableBalance(), 0);
    }

    function test_WithdrawUnreservedNeverTouchesReserved() public {
        _fundAndCreate(CID, BUDGET);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, 0, 1));
        vault.withdrawUnreserved(1);
        assertEq(usdc.balanceOf(address(vault)), BUDGET);
    }

    function test_WithdrawUnreservedUsesUpdatedTreasury() public {
        _fund(10e6);
        vm.startPrank(owner);
        vault.setTreasury(bob);
        vault.withdrawUnreserved(10e6);
        vm.stopPrank();
        assertEq(usdc.balanceOf(bob), 10e6);
        assertEq(usdc.balanceOf(treasury), 0);
    }

    function test_WithdrawReleasedFundsAfterClose() public {
        _fundAndCreate(CID, BUDGET);
        vm.startPrank(owner);
        vault.closeCampaign(CID);
        vault.withdrawUnreserved(BUDGET);
        vm.stopPrank();
        assertEq(usdc.balanceOf(treasury), BUDGET);
    }

    function test_WithdrawWhilePausedAllowed() public {
        _fund(10e6);
        vm.startPrank(owner);
        vault.pause();
        vault.withdrawUnreserved(10e6);
        vm.stopPrank();
        assertEq(usdc.balanceOf(treasury), 10e6);
    }

    function test_DonationsAreUnreservedAndWithdrawable() public {
        _fundAndCreate(CID, BUDGET);
        usdc.mint(address(vault), 7e6); // direct transfer / donation
        assertEq(vault.availableBalance(), 7e6);
        vm.prank(owner);
        vault.withdrawUnreserved(7e6);
        assertEq(vault.totalReserved(), BUDGET);
    }

    function test_RevertWithdrawZero() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.ZeroAmount.selector);
        vault.withdrawUnreserved(0);
    }

    function test_RevertWithdrawMoreThanAvailable() public {
        _fund(1_100e6);
        _create(CID, BUDGET);
        vm.prank(owner);
        vm.expectRevert(
            abi.encodeWithSelector(GullyArcRewardVault.InsufficientUnreserved.selector, 100e6, 100e6 + 1)
        );
        vault.withdrawUnreserved(100e6 + 1);
    }

    function test_RevertWithdrawNonOwner() public {
        _fund(10e6);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.withdrawUnreserved(1e6);
    }

    /// @dev Informational: if vault funds are lost externally (e.g. token blocklist / rebase) so that
    /// balance < totalReserved, availableBalance() panics and blocks createCampaign / withdrawUnreserved.
    function test_AvailableBalanceRevertsIfBalanceBelowReserved() public {
        _fundAndCreate(CID, BUDGET);
        usdc.burn(address(vault), 1);
        vm.expectRevert(stdError.arithmeticError);
        vault.availableBalance();
    }
}
