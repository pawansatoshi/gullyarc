// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {VaultTestBase} from "./GullyArcRewardVault.Base.t.sol";
import {GullyArcRewardVault} from "../GullyArcRewardVault.sol";

contract VaultSignatureTest is VaultTestBase {
    function setUp() public override {
        super.setUp();
        _fundAndCreate(CID, BUDGET);
    }

    function _expectInvalid() internal {
        vm.expectRevert(GullyArcRewardVault.InvalidSignature.selector);
    }

    // ---------------------------------------------------------------- digest
    function test_HashClaimMatchesIndependentEip712Computation() public view {
        bytes32 typeHash = keccak256(
            "Claim(bytes32 campaignId,address recipient,uint128 amount,uint256 nonce,uint64 expiry)"
        );
        bytes32 structHash = keccak256(abi.encode(typeHash, CID, alice, uint128(5e6), uint256(3), uint64(T0 + 99)));
        bytes32 domainTypeHash =
            keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
        bytes32 domain = keccak256(
            abi.encode(
                domainTypeHash,
                keccak256("GullyArcRewardVault"),
                keccak256("1"),
                block.chainid,
                address(vault)
            )
        );
        assertEq(vault.domainSeparator(), domain);
        assertEq(vault.CLAIM_TYPEHASH(), typeHash);
        assertEq(
            vault.hashClaim(CID, alice, 5e6, 3, uint64(T0 + 99)),
            keccak256(abi.encodePacked("\x19\x01", domain, structHash))
        );
    }

    // ---------------------------------------------------------------- bad signatures
    function test_RevertWrongSigner() public {
        (, uint256 badPk) = makeAddrAndKey("attacker");
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, badPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 0, exp, sig);
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_RevertWrongRecipient() public {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(bob); // front-runner / stolen signature
        _expectInvalid();
        vault.claim(CID, 1e6, 0, exp, sig);
        assertEq(usdc.balanceOf(bob), 0);
    }

    function test_RevertTamperedAmount() public {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 2e6, 0, exp, sig);
    }

    function test_RevertTamperedNonce() public {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 1, exp, sig);
    }

    function test_RevertTamperedExpiry() public {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 0, exp + 1, sig);
    }

    function test_RevertSignatureForOtherCampaign() public {
        _fundAndCreate(CID2, BUDGET);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID2, 1e6, 0, exp, sig);
    }

    function test_RevertMalformedSignature() public {
        vm.startPrank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 0, _expiry(), hex"");
        _expectInvalid();
        vault.claim(CID, 1e6, 0, _expiry(), hex"deadbeef");
        _expectInvalid();
        vault.claim(CID, 1e6, 0, _expiry(), new bytes(65));
        vm.stopPrank();
    }

    function test_RevertMalleatedHighSSignature() public {
        uint64 exp = _expiry();
        bytes32 digest = vault.hashClaim(CID, alice, 1e6, 0, exp);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        uint256 n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        bytes32 sHigh = bytes32(n - uint256(s));
        uint8 vFlip = v == 27 ? 28 : 27;
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 0, exp, abi.encodePacked(r, sHigh, vFlip));
    }

    function test_RotatedSignerInvalidatesOldSignatures() public {
        uint64 exp = _expiry();
        bytes memory oldSig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        (address newSigner, uint256 newPk) = makeAddrAndKey("newSigner");
        vm.prank(owner);
        vault.setRewardSigner(newSigner);

        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 0, exp, oldSig);

        bytes memory newSig = _sign(vault, newPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        vault.claim(CID, 1e6, 0, exp, newSig);
        assertEq(usdc.balanceOf(alice), 1e6);
    }

    // ---------------------------------------------------------------- replay protection
    function test_ReplayOnSecondVaultDeploymentFails() public {
        GullyArcRewardVault vault2 = new GullyArcRewardVault(address(usdc), owner, signer, treasury);
        assertTrue(address(vault2) != address(vault));
        usdc.mint(owner, BUDGET);
        vm.startPrank(owner);
        usdc.approve(address(vault2), BUDGET);
        vault2.fund(BUDGET);
        vault2.createCampaign(CID, BUDGET, DEADLINE, META); // identical campaign id & params
        vm.stopPrank();
        assertTrue(vault2.domainSeparator() != vault.domainSeparator());

        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        // valid on vault 1
        vm.prank(alice);
        vault.claim(CID, 1e6, 0, exp, sig);
        // same signature, same signer, same params: rejected by vault 2
        vm.prank(alice);
        _expectInvalidOn();
        vault2.claim(CID, 1e6, 0, exp, sig);
        assertEq(usdc.balanceOf(alice), 1e6);

        // a signature produced for vault2 does work there
        bytes memory sig2 = _sign(vault2, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        vault2.claim(CID, 1e6, 0, exp, sig2);
        assertEq(usdc.balanceOf(alice), 2e6);
    }

    function _expectInvalidOn() internal {
        vm.expectRevert(GullyArcRewardVault.InvalidSignature.selector);
    }

    function test_ReplayAcrossChainIdChangeFails() public {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        bytes32 sepBefore = vault.domainSeparator();

        vm.chainId(block.chainid + 1);
        assertTrue(vault.domainSeparator() != sepBefore);
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 0, exp, sig);

        // re-signed under the new chain id works
        bytes memory sigNew = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.prank(alice);
        vault.claim(CID, 1e6, 0, exp, sigNew);
        assertEq(usdc.balanceOf(alice), 1e6);

        // and the original-chain signature is valid again if the chain id returns
        vm.chainId(block.chainid - 1);
        assertEq(vault.domainSeparator(), sepBefore);
    }

    function testFuzz_SignatureNotReplayableOnOtherChain(uint64 newChainId) public {
        newChainId = uint64(bound(newChainId, 1, type(uint64).max));
        vm.assume(newChainId != block.chainid);
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.chainId(newChainId);
        vm.prank(alice);
        _expectInvalid();
        vault.claim(CID, 1e6, 0, exp, sig);
    }

    function test_SignatureCannotBeReusedByNewNonceOrSecondClaim() public {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, CID, alice, 1e6, 0, exp);
        vm.startPrank(alice);
        vault.claim(CID, 1e6, 0, exp, sig);
        vm.expectRevert(
            abi.encodeWithSelector(
                GullyArcRewardVault.AlreadyClaimed.selector, keccak256(abi.encode(CID, alice, uint256(0)))
            )
        );
        vault.claim(CID, 1e6, 0, exp, sig);
        // using the signature under a different nonce fails signature check
        _expectInvalid();
        vault.claim(CID, 1e6, 1, exp, sig);
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), 1e6);
    }
}
