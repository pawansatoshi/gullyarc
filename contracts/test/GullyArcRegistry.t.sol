// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {GullyArcRegistry} from "../GullyArcRegistry.sol";

contract GullyArcRegistryTest is Test {
    GullyArcRegistry internal reg;

    address internal owner = makeAddr("owner");
    address internal resultsSigner = makeAddr("resultsSigner");
    address internal stranger = makeAddr("stranger");
    address internal alice = makeAddr("alice");

    bytes32 internal constant GAME = keccak256("game-1");
    bytes32 internal constant TID = keccak256("tournament-1");
    bytes32 internal constant RULES1 = keccak256("rules-v1");
    bytes32 internal constant RULES2 = keccak256("rules-v2");
    bytes32 internal constant ROOT = keccak256("root");
    bytes32 internal constant REPLAY = keccak256("replay");
    uint64 internal constant START = uint64(1_700_000_000 + 1 days);
    uint64 internal constant END = uint64(1_700_000_000 + 2 days);

    function setUp() public {
        vm.warp(1_700_000_000);
        reg = new GullyArcRegistry(owner, resultsSigner);
    }

    // ---------------------------------------------------------------- helpers
    function _setupGame() internal {
        vm.startPrank(owner);
        reg.registerGame(GAME, "Gully Cricket");
        reg.publishRules(GAME, 1, RULES1);
        vm.stopPrank();
    }

    function _createTournament() internal {
        _setupGame();
        vm.prank(owner);
        reg.createTournament(TID, GAME, 1, START, END);
    }

    function _finalize() internal {
        _createTournament();
        vm.warp(uint256(END) + 1);
        vm.prank(resultsSigner);
        reg.commitResults(TID, ROOT, REPLAY);
    }

    function _notOwner(address who) internal pure returns (bytes memory) {
        return abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, who);
    }

    // ---------------------------------------------------------------- constructor
    function test_ConstructorState() public view {
        assertEq(reg.owner(), owner);
        assertEq(reg.resultsSigner(), resultsSigner);
        assertFalse(reg.paused());
    }

    function test_ConstructorEmitsSignerUpdated() public {
        vm.expectEmit(true, true, false, false);
        emit GullyArcRegistry.ResultsSignerUpdated(address(0), resultsSigner);
        new GullyArcRegistry(owner, resultsSigner);
    }

    function test_RevertConstructorZeroSigner() public {
        vm.expectRevert(GullyArcRegistry.ZeroAddress.selector);
        new GullyArcRegistry(owner, address(0));
    }

    function test_RevertConstructorZeroOwner() public {
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableInvalidOwner.selector, address(0)));
        new GullyArcRegistry(address(0), resultsSigner);
    }

    // ---------------------------------------------------------------- registerGame
    function test_RegisterGame() public {
        vm.expectEmit(true, false, false, true, address(reg));
        emit GullyArcRegistry.GameRegistered(GAME, "Gully Cricket");
        vm.expectEmit(true, false, false, true, address(reg));
        emit GullyArcRegistry.GameActiveUpdated(GAME, true);
        vm.prank(owner);
        reg.registerGame(GAME, "Gully Cricket");

        GullyArcRegistry.Game memory g = reg.gameOf(GAME);
        assertEq(g.name, "Gully Cricket");
        assertEq(g.latestRulesVersion, 0);
        assertTrue(g.active);
        assertTrue(g.exists);
    }

    function test_RevertRegisterGameDuplicate() public {
        _setupGame();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.GameAlreadyExists.selector, GAME));
        reg.registerGame(GAME, "other");
    }

    function test_RevertRegisterGameEmptyName() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRegistry.EmptyName.selector);
        reg.registerGame(GAME, "");
    }

    function test_RevertRegisterGameNonOwner() public {
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.registerGame(GAME, "x");
    }

    function test_UnregisteredGameReportsNotExists() public view {
        assertFalse(reg.gameOf(GAME).exists);
    }

    // ---------------------------------------------------------------- publishRules
    function test_PublishRulesStoresHashAndEmits() public {
        vm.prank(owner);
        reg.registerGame(GAME, "g");
        vm.expectEmit(true, true, false, true, address(reg));
        emit GullyArcRegistry.RulesPublished(GAME, 1, RULES1);
        vm.prank(owner);
        reg.publishRules(GAME, 1, RULES1);
        assertEq(reg.rulesHashes(GAME, 1), RULES1);
        assertEq(reg.gameOf(GAME).latestRulesVersion, 1);
    }

    function test_PublishRulesAllowsSkippingVersionsButNotGoingBack() public {
        _setupGame();
        vm.startPrank(owner);
        reg.publishRules(GAME, 5, RULES2);
        assertEq(reg.gameOf(GAME).latestRulesVersion, 5);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.InvalidRulesVersion.selector, uint32(3)));
        reg.publishRules(GAME, 3, RULES2);
        vm.stopPrank();
        assertEq(reg.rulesHashes(GAME, 1), RULES1); // earlier version untouched (immutable)
    }

    function test_RevertPublishRulesSameVersionOrZero() public {
        _setupGame();
        vm.startPrank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.InvalidRulesVersion.selector, uint32(1)));
        reg.publishRules(GAME, 1, RULES2); // cannot overwrite
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.InvalidRulesVersion.selector, uint32(0)));
        reg.publishRules(GAME, 0, RULES2);
        vm.stopPrank();
        assertEq(reg.rulesHashes(GAME, 1), RULES1);
    }

    function test_RevertPublishRulesUnknownGame() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.GameNotFound.selector, GAME));
        reg.publishRules(GAME, 1, RULES1);
    }

    function test_RevertPublishRulesZeroHash() public {
        _setupGame();
        vm.prank(owner);
        vm.expectRevert(GullyArcRegistry.ZeroHash.selector);
        reg.publishRules(GAME, 2, bytes32(0));
    }

    function test_RevertPublishRulesNonOwner() public {
        _setupGame();
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.publishRules(GAME, 2, RULES2);
    }

    function testFuzz_PublishRulesStrictlyIncreasing(uint32 v1, uint32 v2) public {
        v1 = uint32(bound(v1, 2, type(uint32).max)); // version 1 already published by _setupGame
        _setupGame();
        vm.startPrank(owner);
        reg.publishRules(GAME, v1, RULES2);
        if (v2 <= v1) {
            vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.InvalidRulesVersion.selector, v2));
            reg.publishRules(GAME, v2, RULES2);
        } else {
            reg.publishRules(GAME, v2, RULES2);
            assertEq(reg.gameOf(GAME).latestRulesVersion, v2);
        }
        vm.stopPrank();
    }

    // ---------------------------------------------------------------- setGameActive
    function test_SetGameActive() public {
        _setupGame();
        vm.expectEmit(true, false, false, true, address(reg));
        emit GullyArcRegistry.GameActiveUpdated(GAME, false);
        vm.prank(owner);
        reg.setGameActive(GAME, false);
        assertFalse(reg.gameOf(GAME).active);
    }

    function test_RevertSetGameActiveUnknownAndNonOwner() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.GameNotFound.selector, GAME));
        reg.setGameActive(GAME, false);
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.setGameActive(GAME, false);
    }

    // ---------------------------------------------------------------- createTournament
    function test_CreateTournament() public {
        _setupGame();
        vm.expectEmit(true, true, false, true, address(reg));
        emit GullyArcRegistry.TournamentCreated(TID, GAME, 1, START, END);
        vm.prank(owner);
        reg.createTournament(TID, GAME, 1, START, END);

        GullyArcRegistry.Tournament memory t = reg.tournamentOf(TID);
        assertEq(t.gameId, GAME);
        assertEq(t.rulesVersion, 1);
        assertEq(t.start, START);
        assertEq(t.end, END);
        assertEq(uint8(t.status), uint8(GullyArcRegistry.TournamentStatus.Scheduled));
        assertEq(t.resultsRoot, bytes32(0));
        assertEq(t.replayBundleHash, bytes32(0));
    }

    function test_RevertCreateTournamentDuplicate() public {
        _createTournament();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentAlreadyExists.selector, TID));
        reg.createTournament(TID, GAME, 1, START, END);
    }

    function test_RevertCreateTournamentUnknownGame() public {
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.GameNotFound.selector, GAME));
        reg.createTournament(TID, GAME, 1, START, END);
    }

    function test_RevertCreateTournamentInactiveGame() public {
        _setupGame();
        vm.startPrank(owner);
        reg.setGameActive(GAME, false);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.GameInactive.selector, GAME));
        reg.createTournament(TID, GAME, 1, START, END);
        vm.stopPrank();
    }

    function test_RevertCreateTournamentUnknownRulesVersion() public {
        _setupGame();
        vm.startPrank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.RulesNotFound.selector, GAME, uint32(2)));
        reg.createTournament(TID, GAME, 2, START, END);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.RulesNotFound.selector, GAME, uint32(0)));
        reg.createTournament(TID, GAME, 0, START, END);
        vm.stopPrank();
    }

    function test_RevertCreateTournamentInvalidSchedule() public {
        _setupGame();
        vm.startPrank(owner);
        vm.expectRevert(GullyArcRegistry.InvalidSchedule.selector);
        reg.createTournament(TID, GAME, 1, END, START);
        vm.expectRevert(GullyArcRegistry.InvalidSchedule.selector);
        reg.createTournament(TID, GAME, 1, START, START);
        vm.stopPrank();
    }

    function test_RevertCreateTournamentNonOwnerAndPaused() public {
        _setupGame();
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.createTournament(TID, GAME, 1, START, END);

        vm.startPrank(owner);
        reg.pause();
        vm.expectRevert(Pausable.EnforcedPause.selector);
        reg.createTournament(TID, GAME, 1, START, END);
        vm.stopPrank();
    }

    function test_DeactivationDoesNotAffectExistingTournament() public {
        _createTournament();
        vm.prank(owner);
        reg.setGameActive(GAME, false);
        vm.warp(uint256(END) + 1);
        vm.prank(resultsSigner);
        reg.commitResults(TID, ROOT, REPLAY);
        assertEq(uint8(reg.tournamentOf(TID).status), uint8(GullyArcRegistry.TournamentStatus.Finalized));
    }

    function testFuzz_ScheduleValidity(uint64 start, uint64 end) public {
        _setupGame();
        vm.prank(owner);
        if (start >= end) vm.expectRevert(GullyArcRegistry.InvalidSchedule.selector);
        reg.createTournament(TID, GAME, 1, start, end);
    }

    // ---------------------------------------------------------------- commitResults
    function test_CommitResultsHappyPath() public {
        _createTournament();
        vm.warp(uint256(END) + 1);
        vm.expectEmit(true, false, false, true, address(reg));
        emit GullyArcRegistry.ResultsCommitted(TID, ROOT, REPLAY);
        vm.prank(resultsSigner);
        reg.commitResults(TID, ROOT, REPLAY);

        GullyArcRegistry.Tournament memory t = reg.tournamentOf(TID);
        assertEq(uint8(t.status), uint8(GullyArcRegistry.TournamentStatus.Finalized));
        assertEq(t.resultsRoot, ROOT);
        assertEq(t.replayBundleHash, REPLAY);
    }

    function test_RevertCommitResultsNotSigner() public {
        _createTournament();
        vm.warp(uint256(END) + 1);
        vm.prank(owner); // even the owner cannot commit
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.UnauthorizedResultsSigner.selector, owner));
        reg.commitResults(TID, ROOT, REPLAY);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.UnauthorizedResultsSigner.selector, stranger));
        reg.commitResults(TID, ROOT, REPLAY);
    }

    function test_RevertCommitResultsOnlyOnce() public {
        _finalize();
        vm.prank(resultsSigner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotScheduled.selector, TID));
        reg.commitResults(TID, keccak256("other"), keccak256("other2"));
        assertEq(reg.tournamentOf(TID).resultsRoot, ROOT);
    }

    function test_RevertCommitResultsUnknownTournament() public {
        vm.prank(resultsSigner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotScheduled.selector, TID));
        reg.commitResults(TID, ROOT, REPLAY);
    }

    function test_RevertCommitResultsBeforeAndAtEnd() public {
        _createTournament();
        vm.startPrank(resultsSigner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotEnded.selector, END));
        reg.commitResults(TID, ROOT, REPLAY);
        vm.warp(END); // strictly after end required
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotEnded.selector, END));
        reg.commitResults(TID, ROOT, REPLAY);
        vm.warp(uint256(END) + 1);
        reg.commitResults(TID, ROOT, REPLAY);
        vm.stopPrank();
    }

    function test_RevertCommitResultsZeroHashes() public {
        _createTournament();
        vm.warp(uint256(END) + 1);
        vm.startPrank(resultsSigner);
        vm.expectRevert(GullyArcRegistry.ZeroHash.selector);
        reg.commitResults(TID, bytes32(0), REPLAY);
        vm.expectRevert(GullyArcRegistry.ZeroHash.selector);
        reg.commitResults(TID, ROOT, bytes32(0));
        vm.stopPrank();
    }

    function test_RevertCommitResultsWhilePaused() public {
        _createTournament();
        vm.warp(uint256(END) + 1);
        vm.prank(owner);
        reg.pause();
        vm.prank(resultsSigner);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        reg.commitResults(TID, ROOT, REPLAY);
        vm.prank(owner);
        reg.unpause();
        vm.prank(resultsSigner);
        reg.commitResults(TID, ROOT, REPLAY);
    }

    function test_RevertCommitResultsAfterCancel() public {
        _createTournament();
        vm.prank(owner);
        reg.cancelTournament(TID);
        vm.warp(uint256(END) + 1);
        vm.prank(resultsSigner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotScheduled.selector, TID));
        reg.commitResults(TID, ROOT, REPLAY);
    }

    function testFuzz_CommitOnlyStrictlyAfterEnd(uint64 ts) public {
        _createTournament();
        ts = uint64(bound(ts, 1_700_000_000, uint256(END) * 2));
        vm.warp(ts);
        vm.prank(resultsSigner);
        if (ts <= END) vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotEnded.selector, END));
        reg.commitResults(TID, ROOT, REPLAY);
    }

    function test_RotatedSignerReplacesOldOne() public {
        _createTournament();
        vm.warp(uint256(END) + 1);
        vm.expectEmit(true, true, false, false, address(reg));
        emit GullyArcRegistry.ResultsSignerUpdated(resultsSigner, alice);
        vm.prank(owner);
        reg.setResultsSigner(alice);
        assertEq(reg.resultsSigner(), alice);

        vm.prank(resultsSigner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.UnauthorizedResultsSigner.selector, resultsSigner));
        reg.commitResults(TID, ROOT, REPLAY);
        vm.prank(alice);
        reg.commitResults(TID, ROOT, REPLAY);
    }

    function test_RevertSetResultsSignerZeroAndNonOwner() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRegistry.ZeroAddress.selector);
        reg.setResultsSigner(address(0));
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.setResultsSigner(alice);
    }

    // ---------------------------------------------------------------- cancelTournament
    function test_CancelTournament() public {
        _createTournament();
        vm.expectEmit(true, false, false, false, address(reg));
        emit GullyArcRegistry.TournamentCancelled(TID);
        vm.prank(owner);
        reg.cancelTournament(TID);
        assertEq(uint8(reg.tournamentOf(TID).status), uint8(GullyArcRegistry.TournamentStatus.Cancelled));
    }

    function test_CancelWhilePausedAllowed() public {
        _createTournament();
        vm.startPrank(owner);
        reg.pause();
        reg.cancelTournament(TID);
        vm.stopPrank();
        assertEq(uint8(reg.tournamentOf(TID).status), uint8(GullyArcRegistry.TournamentStatus.Cancelled));
    }

    function test_RevertCancelTwiceFinalizedUnknownNonOwner() public {
        _createTournament();
        vm.startPrank(owner);
        reg.cancelTournament(TID);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotScheduled.selector, TID));
        reg.cancelTournament(TID);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotScheduled.selector, keccak256("nope")));
        reg.cancelTournament(keccak256("nope"));
        vm.stopPrank();

        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.cancelTournament(TID);
    }

    function test_RevertCancelFinalized() public {
        _finalize();
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentNotScheduled.selector, TID));
        reg.cancelTournament(TID);
    }

    function test_CancelledTournamentIdCannotBeReused() public {
        _createTournament();
        vm.startPrank(owner);
        reg.cancelTournament(TID);
        vm.expectRevert(abi.encodeWithSelector(GullyArcRegistry.TournamentAlreadyExists.selector, TID));
        reg.createTournament(TID, GAME, 1, START, END);
        vm.stopPrank();
    }

    // ---------------------------------------------------------------- pause / ownership
    function test_PauseAccessControl() public {
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.pause();
        vm.prank(owner);
        reg.pause();
        assertTrue(reg.paused());
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.unpause();
        vm.prank(owner);
        reg.unpause();
        assertFalse(reg.paused());
    }

    function test_Ownable2StepHandover() public {
        vm.prank(owner);
        reg.transferOwnership(alice);
        assertEq(reg.owner(), owner);
        assertEq(reg.pendingOwner(), alice);
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.acceptOwnership();
        vm.prank(alice);
        reg.acceptOwnership();
        assertEq(reg.owner(), alice);
        vm.prank(owner);
        vm.expectRevert(_notOwner(owner));
        reg.pause();
    }

    function test_RenounceOwnershipDisabled() public {
        vm.prank(owner);
        vm.expectRevert(GullyArcRegistry.RenounceOwnershipDisabled.selector);
        reg.renounceOwnership();
        assertEq(reg.owner(), owner);
        vm.prank(stranger);
        vm.expectRevert(_notOwner(stranger));
        reg.renounceOwnership();
    }
}
