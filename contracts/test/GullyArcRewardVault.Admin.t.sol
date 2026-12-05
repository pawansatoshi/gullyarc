// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {VaultTestBase, MockUSDC} from "./GullyArcRewardVault.Base.t.sol";
import {GullyArcRewardVault} from "../GullyArcRewardVault.sol";

contract VaultAdminTest is VaultTestBase {
    // ---------------------------------------------------------------- deployment
    function test_DeploySetsState() public view {
        assertEq(address(vault.usdc()), address(usdc));
        assertEq(vault.owner(), owner);
        assertEq(vault.rewardSigner(), signer);
        assertEq(vault.treasury(), treasury);
        assertEq(vault.totalReserved(), 0);
        assertEq(vault.availableBalance(), 0);
        assertFalse(vault.paused());
    }

    function test_DeployEmitsRoleEvents() public {
        vm.expectEmit(true, true, false, false);
        emit GullyArcRewardVault.RewardSignerUpdated(address(0), signer);
        vm.expectEmit(true, true, false, false);
        emit GullyArcRewardVault.TreasuryUpdated(address(0), treasury);
        new GullyArcRewardVault(address(usdc), owner, signer, treasury);
    }

    function test_RevertDeployZeroUsdc() public {
        vm.expectRevert(GullyArcRewardVault.ZeroAddress.selector);
        new GullyArcRewardVault(address(0), owner, signer, treasury);
    }

    function test_RevertDeployZeroSigner() public {
        vm.expectRevert(GullyArcRewardVault.ZeroAddress.selector);
        new GullyArcRewardVault(address(usdc), owner, address(0), treasury);
    }

    function test_RevertDeployZeroTreasury() public {
        vm.expectRevert(GullyArcRewardVault.ZeroAddress.selector);
        new GullyArcRewardVault(address(usdc), owner, signer, address(0));
    }

    function test_RevertDeployZeroOwner() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableInvalidOwner.selector, address(0)));
        new GullyArcRewardVault(address(usdc), address(0), signer, treasury);
    }

    // ---------------------------------------------------------------- setFunder
    function test_SetFunderHappyAndEvent() public {
        vm.expectEmit(true, false, false, true, address(vault));
        emit GullyArcRewardVault.FunderUpdated(funder, true);
        vm.prank(owner);
        vault.setFunder(funder, true);
        assertTrue(vault.funders(funder));

        vm.prank(owner);
        vault.setFunder(funder, false);
        assertFalse(vault.funders(funder));
    }

    function test_RevertSetFunderZero() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.ZeroAddress.selector);
        vault.setFunder(address(0), true);
    }

    function test_RevertSetFunderNonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.setFunder(funder, true);
    }

    // ---------------------------------------------------------------- setRewardSigner
    function test_SetRewardSignerHappyAndEvent() public {
        vm.expectEmit(true, true, false, false, address(vault));
        emit GullyArcRewardVault.RewardSignerUpdated(signer, alice);
        vm.prank(owner);
        vault.setRewardSigner(alice);
        assertEq(vault.rewardSigner(), alice);
    }

    function test_RevertSetRewardSignerZero() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.ZeroAddress.selector);
        vault.setRewardSigner(address(0));
    }

    function test_RevertSetRewardSignerNonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.setRewardSigner(alice);
    }

    // ---------------------------------------------------------------- setTreasury
    function test_SetTreasuryHappyAndEvent() public {
        vm.expectEmit(true, true, false, false, address(vault));
        emit GullyArcRewardVault.TreasuryUpdated(treasury, alice);
        vm.prank(owner);
        vault.setTreasury(alice);
        assertEq(vault.treasury(), alice);
    }

    function test_RevertSetTreasuryZero() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.ZeroAddress.selector);
        vault.setTreasury(address(0));
    }

    function test_RevertSetTreasuryNonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.setTreasury(alice);
    }

    // ---------------------------------------------------------------- pause / unpause
    function test_PauseUnpause() public {
        vm.prank(owner);
        vault.pause();
        assertTrue(vault.paused());
        vm.prank(owner);
        vault.unpause();
        assertFalse(vault.paused());
    }

    function test_RevertPauseNonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.pause();
    }

    function test_RevertUnpauseNonOwner() public {
        vm.prank(owner);
        vault.pause();
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.unpause();
    }

    function test_RevertDoublePauseAndUnpauseWhenNotPaused() public {
        vm.prank(owner);
        vm.expectRevert(Pausable.ExpectedPause.selector);
        vault.unpause();
        vm.prank(owner);
        vault.pause();
        vm.prank(owner);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vault.pause();
    }

    // ---------------------------------------------------------------- fund
    function test_OwnerFundsVaultWithoutReserving() public {
        usdc.mint(owner, 500e6);
        vm.startPrank(owner);
        usdc.approve(address(vault), 500e6);
        vm.expectEmit(true, false, false, true, address(vault));
        emit GullyArcRewardVault.Funded(owner, 500e6);
        vault.fund(500e6);
        vm.stopPrank();
        assertEq(usdc.balanceOf(address(vault)), 500e6);
        assertEq(vault.totalReserved(), 0);
        assertEq(vault.availableBalance(), 500e6);
    }

    function test_AllowedFunderCanFundAndRemovedFunderCannot() public {
        vm.prank(owner);
        vault.setFunder(funder, true);
        usdc.mint(funder, 100e6);
        vm.startPrank(funder);
        usdc.approve(address(vault), 100e6);
        vault.fund(40e6);
        vm.stopPrank();
        assertEq(vault.availableBalance(), 40e6);

        vm.prank(owner);
        vault.setFunder(funder, false);
        vm.prank(funder);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.UnauthorizedFunder.selector, funder));
        vault.fund(1e6);
    }

    function test_RevertFundUnauthorized() public {
        usdc.mint(stranger, 10e6);
        vm.startPrank(stranger);
        usdc.approve(address(vault), 10e6);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRewardVault.UnauthorizedFunder.selector, stranger));
        vault.fund(10e6);
        vm.stopPrank();
    }

    function test_RevertFundZero() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.ZeroAmount.selector);
        vault.fund(0);
    }

    function test_RevertFundWithoutAllowance() public {
        usdc.mint(owner, 10e6);
        vm.prank(owner);
        vm.expectRevert();
        vault.fund(10e6);
    }

    function test_FundWorksWhilePaused() public {
        vm.prank(owner);
        vault.pause();
        _fund(5e6);
        assertEq(vault.availableBalance(), 5e6);
    }

    // ---------------------------------------------------------------- ownership
    function test_Ownable2StepHandover() public {
        vm.prank(owner);
        vault.transferOwnership(alice);
        // not yet transferred
        assertEq(vault.owner(), owner);
        assertEq(vault.pendingOwner(), alice);

        vm.prank(alice);
        vault.acceptOwnership();
        assertEq(vault.owner(), alice);
        assertEq(vault.pendingOwner(), address(0));

        // old owner lost privileges, new owner has them
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, owner));
        vault.pause();
        vm.prank(alice);
        vault.pause();
        assertTrue(vault.paused());
    }

    function test_RevertAcceptOwnershipByNonPending() public {
        vm.prank(owner);
        vault.transferOwnership(alice);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bob));
        vault.acceptOwnership();
        assertEq(vault.owner(), owner);
    }

    function test_RevertTransferOwnershipNonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.transferOwnership(stranger);
    }

    function test_OwnerCanOverwritePendingOwner() public {
        vm.startPrank(owner);
        vault.transferOwnership(alice);
        vault.transferOwnership(bob);
        vm.stopPrank();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        vault.acceptOwnership();
        vm.prank(bob);
        vault.acceptOwnership();
        assertEq(vault.owner(), bob);
    }

    function test_RenounceOwnershipDisabled() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRewardVault.RenounceOwnershipDisabled.selector);
        vault.renounceOwnership();
        assertEq(vault.owner(), owner);
    }

    function test_RenounceOwnershipNonOwnerReverts() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.renounceOwnership();
    }
}
