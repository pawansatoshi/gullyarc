// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {GullyArcRegistry} from "../GullyArcRegistry.sol";

/// @dev verifyResult against a hand-built 4-leaf sorted-pair Merkle tree with double-hashed leaves.
contract GullyArcRegistryMerkleTest is Test {
    GullyArcRegistry internal reg;
    address internal owner = makeAddr("owner");
    address internal resultsSigner = makeAddr("resultsSigner");

    bytes32 internal constant GAME = keccak256("game-1");
    bytes32 internal constant TID = keccak256("tournament-1");
    uint64 internal constant END = uint64(1_700_000_000 + 2 days);

    bytes32[4] internal leaves;
    bytes32 internal n01;
    bytes32 internal n23;
    bytes32 internal root;

    function _pair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encodePacked(a, b)) : keccak256(abi.encodePacked(b, a));
    }

    function _leaf(address who, uint256 rank) internal view returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(block.chainid, address(reg), TID, who, rank))));
    }

    function _proof(uint256 i) internal view returns (bytes32[] memory p) {
        p = new bytes32[](2);
        p[0] = leaves[i ^ 1];
        p[1] = i < 2 ? n23 : n01;
    }

    function setUp() public {
        vm.warp(1_700_000_000);
        reg = new GullyArcRegistry(owner, resultsSigner);
        for (uint256 i; i < 4; i++) {
            leaves[i] = _leaf(makeAddr(string(abi.encodePacked("p", vm.toString(i)))), i + 1);
        }
        n01 = _pair(leaves[0], leaves[1]);
        n23 = _pair(leaves[2], leaves[3]);
        root = _pair(n01, n23);

        vm.startPrank(owner);
        reg.registerGame(GAME, "g");
        reg.publishRules(GAME, 1, keccak256("r"));
        reg.createTournament(TID, GAME, 1, uint64(1_700_000_000 + 1 days), END);
        vm.stopPrank();
    }

    function _finalize() internal {
        vm.warp(uint256(END) + 1);
        vm.prank(resultsSigner);
        reg.commitResults(TID, root, keccak256("replay"));
    }

    function test_VerifyResultValidProofsForEveryLeaf() public {
        _finalize();
        for (uint256 i; i < 4; i++) {
            assertTrue(reg.verifyResult(TID, _proof(i), leaves[i]));
        }
    }

    function test_VerifyResultRejectsWrongLeaf() public {
        _finalize();
        bytes32 fake = _leaf(makeAddr("outsider"), 1);
        assertFalse(reg.verifyResult(TID, _proof(0), fake));
        // proof of leaf 0 does not validate leaf 1
        assertFalse(reg.verifyResult(TID, _proof(0), leaves[1]));
    }

    function test_VerifyResultRejectsTamperedProof() public {
        _finalize();
        bytes32[] memory p = _proof(0);
        p[1] = keccak256("tampered");
        assertFalse(reg.verifyResult(TID, p, leaves[0]));
        bytes32[] memory empty = new bytes32[](0);
        assertFalse(reg.verifyResult(TID, empty, leaves[0]));
    }

    function test_VerifyResultRejectsLeafFromOtherTournament() public {
        _finalize();
        // domain-bound leaf for a different tournament id is not in the tree
        bytes32 other = keccak256(
            bytes.concat(
                keccak256(
                    abi.encode(block.chainid, address(reg), keccak256("tournament-2"), makeAddr("p0"), uint256(1))
                )
            )
        );
        assertFalse(reg.verifyResult(TID, _proof(0), other));
    }

    function test_VerifyResultFalseBeforeFinalization() public view {
        // scheduled tournament: root is zero, status is not Finalized
        assertFalse(reg.verifyResult(TID, _proof(0), leaves[0]));
    }

    function test_VerifyResultFalseWhenCancelledOrUnknown() public {
        vm.prank(owner);
        reg.cancelTournament(TID);
        assertFalse(reg.verifyResult(TID, _proof(0), leaves[0]));
        assertFalse(reg.verifyResult(keccak256("unknown"), _proof(0), leaves[0]));
    }

    function test_VerifyResultSingleLeafTree() public {
        // root == leaf, empty proof
        bytes32 t2 = keccak256("tournament-single");
        vm.prank(owner);
        reg.createTournament(t2, GAME, 1, uint64(1_700_000_000 + 1 days), END);
        vm.warp(uint256(END) + 1);
        vm.prank(resultsSigner);
        reg.commitResults(t2, leaves[0], keccak256("replay"));
        assertTrue(reg.verifyResult(t2, new bytes32[](0), leaves[0]));
        assertFalse(reg.verifyResult(t2, new bytes32[](0), leaves[1]));
    }

    function testFuzz_VerifyResultRandomLeafRejected(bytes32 leaf) public {
        vm.assume(leaf != leaves[0] && leaf != leaves[1] && leaf != leaves[2] && leaf != leaves[3]);
        _finalize();
        assertFalse(reg.verifyResult(TID, _proof(0), leaf));
    }
}
