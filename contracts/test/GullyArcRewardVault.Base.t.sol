// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {GullyArcRewardVault} from "../GullyArcRewardVault.sol";

/// @dev 6-decimal mock USDC used by every vault test file.
contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "mUSDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    /// @dev Simulates an external loss of vault funds (blocklist / rebase) for robustness tests.
    function burn(address from, uint256 amount) external {
        _burn(from, amount);
    }
}

abstract contract VaultTestBase is Test {
    MockUSDC internal usdc;
    GullyArcRewardVault internal vault;

    address internal owner = makeAddr("owner");
    address internal treasury = makeAddr("treasury");
    address internal funder = makeAddr("funder");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal stranger = makeAddr("stranger");
    address internal signer;
    uint256 internal signerPk;

    bytes32 internal constant CID = keccak256("campaign-1");
    bytes32 internal constant CID2 = keccak256("campaign-2");
    bytes32 internal constant META = keccak256("metadata");
    uint256 internal constant T0 = 1_700_000_000;
    uint64 internal constant DEADLINE = uint64(T0 + 30 days);
    uint128 internal constant BUDGET = 1_000e6;

    function setUp() public virtual {
        vm.warp(T0);
        (signer, signerPk) = makeAddrAndKey("signer");
        usdc = new MockUSDC();
        vault = new GullyArcRewardVault(address(usdc), owner, signer, treasury);
    }

    /// @dev Owner mints + approves + funds the vault with `amount`.
    function _fund(uint256 amount) internal {
        usdc.mint(owner, amount);
        vm.startPrank(owner);
        usdc.approve(address(vault), amount);
        vault.fund(amount);
        vm.stopPrank();
    }

    function _create(bytes32 id, uint128 budget) internal {
        vm.prank(owner);
        vault.createCampaign(id, budget, DEADLINE, META);
    }

    function _fundAndCreate(bytes32 id, uint128 budget) internal {
        _fund(budget);
        _create(id, budget);
    }

    function _expiry() internal view returns (uint64) {
        return uint64(block.timestamp + 1 days);
    }

    function _sign(
        GullyArcRewardVault v,
        uint256 pk,
        bytes32 id,
        address recipient,
        uint128 amount,
        uint256 nonce,
        uint64 expiry
    ) internal view returns (bytes memory) {
        bytes32 digest = v.hashClaim(id, recipient, amount, nonce, expiry);
        (uint8 vv, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, vv);
    }

    /// @dev Signs with the legitimate signer and claims as `who`.
    function _claimAs(address who, bytes32 id, uint128 amount, uint256 nonce) internal {
        uint64 exp = _expiry();
        bytes memory sig = _sign(vault, signerPk, id, who, amount, nonce, exp);
        vm.prank(who);
        vault.claim(id, amount, nonce, exp, sig);
    }
}
