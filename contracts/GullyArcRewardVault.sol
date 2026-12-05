// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {SignatureChecker} from "@openzeppelin/contracts/utils/cryptography/SignatureChecker.sol";

/// @title GullyArcRewardVault
/// @notice Sponsor-funded rewards only: no wagers, entry fees, deposits, or player-funded pools.
/// @dev All amounts are six-decimal ERC-20 USDC base units, never native gas units.
/// Direct token transfers cannot be blocked and are treated as unreserved donations.
/// The owner may cancel campaigns at any time, releasing their unclaimed reservations.
contract GullyArcRewardVault is Ownable2Step, Pausable, ReentrancyGuard, EIP712 {
    using SafeERC20 for IERC20;

    enum CampaignStatus { None, Active, Closed }

    struct Campaign {
        uint128 budget;
        uint128 claimed;
        uint64 claimDeadline;
        CampaignStatus status;
        bytes32 metadataHash;
    }

    IERC20 public immutable usdc;
    address public rewardSigner;
    address public treasury;
    mapping(address => bool) public funders;
    mapping(bytes32 => bool) public claimedIds;
    mapping(bytes32 => Campaign) private _campaigns;
    uint256 public totalReserved;

    bytes32 public constant CLAIM_TYPEHASH = keccak256(
        "Claim(bytes32 campaignId,address recipient,uint128 amount,uint256 nonce,uint64 expiry)"
    );

    error ZeroAddress();
    error ZeroAmount();
    error UnauthorizedFunder(address account);
    error CampaignAlreadyExists(bytes32 campaignId);
    error CampaignNotActive(bytes32 campaignId);
    error InvalidDeadline();
    error ClaimExpired();
    error BudgetExceeded();
    error InsufficientUnreserved(uint256 available, uint256 requested);
    error AlreadyClaimed(bytes32 claimId);
    error InvalidSignature();
    error RenounceOwnershipDisabled();

    event RewardSignerUpdated(address indexed previousSigner, address indexed newSigner);
    event TreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);
    event FunderUpdated(address indexed funder, bool allowed);
    event Funded(address indexed funder, uint256 amount);
    event CampaignCreated(
        bytes32 indexed campaignId, uint128 budget, uint64 claimDeadline, bytes32 metadataHash
    );
    event Claimed(bytes32 indexed campaignId, address indexed recipient, uint128 amount, uint256 nonce);
    event CampaignClosed(bytes32 indexed campaignId, uint256 released);
    event UnreservedWithdrawn(address indexed treasury, uint256 amount);

    /// @notice Initializes the immutable USDC token and independent owner, signer, and treasury roles.
    /// @dev Configure the actual six-decimal USDC ERC-20 address, not a native gas representation.
    constructor(address usdc_, address owner_, address rewardSigner_, address treasury_)
        Ownable(owner_)
        EIP712("GullyArcRewardVault", "1")
    {
        if (usdc_ == address(0) || rewardSigner_ == address(0) || treasury_ == address(0)) {
            revert ZeroAddress();
        }
        usdc = IERC20(usdc_);
        rewardSigner = rewardSigner_;
        treasury = treasury_;
        emit RewardSignerUpdated(address(0), rewardSigner_);
        emit TreasuryUpdated(address(0), treasury_);
    }

    /// @notice Authorizes or removes a project/sponsor funder; never use this as paid player entry.
    function setFunder(address funder, bool allowed) external onlyOwner {
        if (funder == address(0)) revert ZeroAddress();
        funders[funder] = allowed;
        emit FunderUpdated(funder, allowed);
    }

    /// @notice Rotates the reward signer; outstanding signatures are checked against the current signer.
    function setRewardSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        address previous = rewardSigner;
        rewardSigner = newSigner;
        emit RewardSignerUpdated(previous, newSigner);
    }

    /// @notice Changes the sole destination for unreserved withdrawals.
    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert ZeroAddress();
        address previous = treasury;
        treasury = newTreasury;
        emit TreasuryUpdated(previous, newTreasury);
    }

    /// @notice Pauses claims and campaign creation, but not funding, closure, or unreserved withdrawals.
    function pause() external onlyOwner { _pause(); }

    /// @notice Resumes claims and campaign creation.
    function unpause() external onlyOwner { _unpause(); }

    /// @notice Transfers approved project/sponsor USDC into the vault without reserving it.
    function fund(uint256 amount) external nonReentrant {
        if (msg.sender != owner() && !funders[msg.sender]) revert UnauthorizedFunder(msg.sender);
        if (amount == 0) revert ZeroAmount();
        usdc.safeTransferFrom(msg.sender, address(this), amount);
        emit Funded(msg.sender, amount);
    }

    /// @notice Reserves an already-funded budget for a unique campaign and immutable rules reference.
    function createCampaign(bytes32 campaignId, uint128 budget, uint64 claimDeadline, bytes32 metadataHash)
        external onlyOwner whenNotPaused
    {
        if (_campaigns[campaignId].status != CampaignStatus.None) revert CampaignAlreadyExists(campaignId);
        if (budget == 0) revert ZeroAmount();
        if (claimDeadline <= block.timestamp) revert InvalidDeadline();
        uint256 available = availableBalance();
        if (budget > available) revert InsufficientUnreserved(available, budget);
        _campaigns[campaignId] = Campaign(budget, 0, claimDeadline, CampaignStatus.Active, metadataHash);
        totalReserved += budget;
        emit CampaignCreated(campaignId, budget, claimDeadline, metadataHash);
    }

    /// @notice Redeems a signed reward exclusively to the caller; requires no player token approval.
    /// @dev Nonces are scoped to campaign and recipient; expiry and campaign deadlines are inclusive.
    function claim(bytes32 campaignId, uint128 amount, uint256 nonce, uint64 expiry, bytes calldata signature)
        external nonReentrant whenNotPaused
    {
        Campaign storage campaign = _campaigns[campaignId];
        if (campaign.status != CampaignStatus.Active) revert CampaignNotActive(campaignId);
        if (block.timestamp > campaign.claimDeadline || block.timestamp > expiry) revert ClaimExpired();
        if (amount == 0) revert ZeroAmount();
        if (uint256(campaign.claimed) + amount > campaign.budget) revert BudgetExceeded();
        bytes32 claimId = _claimId(campaignId, msg.sender, nonce);
        if (claimedIds[claimId]) revert AlreadyClaimed(claimId);
        if (!SignatureChecker.isValidSignatureNow(
            rewardSigner, hashClaim(campaignId, msg.sender, amount, nonce, expiry), signature
        )) revert InvalidSignature();

        claimedIds[claimId] = true;
        campaign.claimed += amount;
        totalReserved -= amount;
        usdc.safeTransfer(msg.sender, amount);
        emit Claimed(campaignId, msg.sender, amount, nonce);
    }

    /// @notice Cancels an active campaign at any time, permanently disabling claims and releasing leftovers.
    function closeCampaign(bytes32 campaignId) external onlyOwner {
        Campaign storage campaign = _campaigns[campaignId];
        if (campaign.status != CampaignStatus.Active) revert CampaignNotActive(campaignId);
        uint256 released = uint256(campaign.budget) - campaign.claimed;
        campaign.status = CampaignStatus.Closed;
        totalReserved -= released;
        emit CampaignClosed(campaignId, released);
    }

    /// @notice Sends only unreserved USDC to the configured treasury, never an arbitrary recipient.
    function withdrawUnreserved(uint256 amount) external onlyOwner nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 available = availableBalance();
        if (amount > available) revert InsufficientUnreserved(available, amount);
        address destination = treasury;
        usdc.safeTransfer(destination, amount);
        emit UnreservedWithdrawn(destination, amount);
    }

    /// @notice Returns the USDC balance not committed to outstanding campaign rewards.
    function availableBalance() public view returns (uint256) {
        return usdc.balanceOf(address(this)) - totalReserved;
    }

    /// @notice Returns campaign accounting and its offchain, non-personal metadata reference.
    function campaignOf(bytes32 campaignId) external view returns (Campaign memory) {
        return _campaigns[campaignId];
    }

    /// @notice Reports whether a campaign/recipient/nonce combination has been consumed.
    function isClaimed(bytes32 campaignId, address recipient, uint256 nonce) external view returns (bool) {
        return claimedIds[_claimId(campaignId, recipient, nonce)];
    }

    /// @notice Returns the EIP-712 digest bound to this vault and the current chain ID.
    function hashClaim(bytes32 campaignId, address recipient, uint128 amount, uint256 nonce, uint64 expiry)
        public view returns (bytes32)
    {
        return _hashTypedDataV4(keccak256(abi.encode(
            CLAIM_TYPEHASH, campaignId, recipient, amount, nonce, expiry
        )));
    }

    /// @notice Returns the current EIP-712 domain separator.
    function domainSeparator() external view returns (bytes32) { return _domainSeparatorV4(); }

    /// @notice Always reverts; ownership cannot be abandoned.
    function renounceOwnership() public override onlyOwner { revert RenounceOwnershipDisabled(); }

    function _claimId(bytes32 campaignId, address recipient, uint256 nonce) private pure returns (bytes32) {
        return keccak256(abi.encode(campaignId, recipient, nonce));
    }
}
