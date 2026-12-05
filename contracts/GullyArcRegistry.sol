// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title GullyArcRegistry
/// @notice Free-entry game rules and tournament commitments; no payments, deposits, or gameplay movement.
/// @dev Store no personal data. Results are backend commitments, not onchain adjudication of gameplay.
contract GullyArcRegistry is Ownable2Step, Pausable {
    enum TournamentStatus { None, Scheduled, Finalized, Cancelled }

    struct Game {
        string name;
        uint32 latestRulesVersion;
        bool active;
        bool exists;
    }

    struct Tournament {
        bytes32 gameId;
        uint32 rulesVersion;
        uint64 start;
        uint64 end;
        TournamentStatus status;
        bytes32 resultsRoot;
        bytes32 replayBundleHash;
    }

    address public resultsSigner;
    mapping(bytes32 => Game) private _games;
    mapping(bytes32 => mapping(uint32 => bytes32)) public rulesHashes;
    mapping(bytes32 => Tournament) private _tournaments;

    error ZeroAddress();
    error EmptyName();
    error ZeroHash();
    error GameAlreadyExists(bytes32 gameId);
    error GameNotFound(bytes32 gameId);
    error GameInactive(bytes32 gameId);
    error InvalidRulesVersion(uint32 version);
    error RulesNotFound(bytes32 gameId, uint32 version);
    error TournamentAlreadyExists(bytes32 tournamentId);
    error TournamentNotScheduled(bytes32 tournamentId);
    error InvalidSchedule();
    error TournamentNotEnded(uint64 end);
    error UnauthorizedResultsSigner(address account);
    error RenounceOwnershipDisabled();

    event GameRegistered(bytes32 indexed gameId, string name);
    event RulesPublished(bytes32 indexed gameId, uint32 indexed version, bytes32 rulesHash);
    event GameActiveUpdated(bytes32 indexed gameId, bool active);
    event TournamentCreated(
        bytes32 indexed tournamentId, bytes32 indexed gameId, uint32 rulesVersion, uint64 start, uint64 end
    );
    event ResultsCommitted(bytes32 indexed tournamentId, bytes32 resultsRoot, bytes32 replayBundleHash);
    event TournamentCancelled(bytes32 indexed tournamentId);
    event ResultsSignerUpdated(address indexed previousSigner, address indexed newSigner);

    /// @notice Initializes the owner and backend results operator; both must be nonzero.
    constructor(address owner_, address resultsSigner_) Ownable(owner_) {
        if (resultsSigner_ == address(0)) revert ZeroAddress();
        resultsSigner = resultsSigner_;
        emit ResultsSignerUpdated(address(0), resultsSigner_);
    }

    /// @notice Registers a unique game, initially active; the name must contain no personal data.
    function registerGame(bytes32 gameId, string calldata name) external onlyOwner {
        if (_games[gameId].exists) revert GameAlreadyExists(gameId);
        if (bytes(name).length == 0) revert EmptyName();
        _games[gameId] = Game(name, 0, true, true);
        emit GameRegistered(gameId, name);
        emit GameActiveUpdated(gameId, true);
    }

    /// @notice Publishes a nonzero immutable rules hash under a strictly increasing, positive version.
    function publishRules(bytes32 gameId, uint32 version, bytes32 rulesHash) external onlyOwner {
        Game storage game = _games[gameId];
        if (!game.exists) revert GameNotFound(gameId);
        if (version <= game.latestRulesVersion) revert InvalidRulesVersion(version);
        if (rulesHash == bytes32(0)) revert ZeroHash();
        rulesHashes[gameId][version] = rulesHash;
        game.latestRulesVersion = version;
        emit RulesPublished(gameId, version, rulesHash);
    }

    /// @notice Enables or disables new tournaments for a registered game, without altering existing ones.
    function setGameActive(bytes32 gameId, bool active) external onlyOwner {
        Game storage game = _games[gameId];
        if (!game.exists) revert GameNotFound(gameId);
        game.active = active;
        emit GameActiveUpdated(gameId, active);
    }

    /// @notice Schedules a unique, free-entry tournament referencing an existing immutable rules version.
    /// @dev No entry fees, deposits, or participant-funded reward pools are supported.
    function createTournament(bytes32 tournamentId, bytes32 gameId, uint32 rulesVersion, uint64 start, uint64 end)
        external onlyOwner whenNotPaused
    {
        if (_tournaments[tournamentId].status != TournamentStatus.None) {
            revert TournamentAlreadyExists(tournamentId);
        }
        Game storage game = _games[gameId];
        if (!game.exists) revert GameNotFound(gameId);
        if (!game.active) revert GameInactive(gameId);
        if (rulesHashes[gameId][rulesVersion] == bytes32(0)) revert RulesNotFound(gameId, rulesVersion);
        if (start >= end) revert InvalidSchedule();
        _tournaments[tournamentId] = Tournament(
            gameId, rulesVersion, start, end, TournamentStatus.Scheduled, bytes32(0), bytes32(0)
        );
        emit TournamentCreated(tournamentId, gameId, rulesVersion, start, end);
    }

    /// @notice Commits results exactly once, strictly after the end, by the current backend results signer.
    /// @dev Both hashes must be nonzero and refer only to non-personal result/replay material.
    function commitResults(bytes32 tournamentId, bytes32 resultsRoot, bytes32 replayBundleHash)
        external whenNotPaused
    {
        if (msg.sender != resultsSigner) revert UnauthorizedResultsSigner(msg.sender);
        Tournament storage tournament = _tournaments[tournamentId];
        if (tournament.status != TournamentStatus.Scheduled) revert TournamentNotScheduled(tournamentId);
        if (block.timestamp <= tournament.end) revert TournamentNotEnded(tournament.end);
        if (resultsRoot == bytes32(0) || replayBundleHash == bytes32(0)) revert ZeroHash();
        tournament.status = TournamentStatus.Finalized;
        tournament.resultsRoot = resultsRoot;
        tournament.replayBundleHash = replayBundleHash;
        emit ResultsCommitted(tournamentId, resultsRoot, replayBundleHash);
    }

    /// @notice Cancels a scheduled tournament permanently; available even while paused.
    function cancelTournament(bytes32 tournamentId) external onlyOwner {
        Tournament storage tournament = _tournaments[tournamentId];
        if (tournament.status != TournamentStatus.Scheduled) revert TournamentNotScheduled(tournamentId);
        tournament.status = TournamentStatus.Cancelled;
        emit TournamentCancelled(tournamentId);
    }

    /// @notice Rotates the backend operator permitted to commit tournament results.
    function setResultsSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        address previous = resultsSigner;
        resultsSigner = newSigner;
        emit ResultsSignerUpdated(previous, newSigner);
    }

    /// @notice Pauses new tournament creation and result commitments, but not administrative cancellation.
    function pause() external onlyOwner { _pause(); }

    /// @notice Resumes new tournament creation and result commitments.
    function unpause() external onlyOwner { _unpause(); }

    /// @notice Verifies membership in a finalized tournament's sorted-pair Merkle tree.
    /// @dev Use domain-bound, double-hashed leaves offchain, e.g. keccak256(bytes.concat(
    /// keccak256(abi.encode(block.chainid, address(this), tournamentId, recipient, rank)))).
    /// The caller supplies the leaf; membership does not itself authorize any vault reward.
    function verifyResult(bytes32 tournamentId, bytes32[] calldata proof, bytes32 leaf)
        external view returns (bool)
    {
        Tournament storage tournament = _tournaments[tournamentId];
        return tournament.status == TournamentStatus.Finalized
            && MerkleProof.verifyCalldata(proof, tournament.resultsRoot, leaf);
    }

    /// @notice Returns game configuration, including registration and activation status.
    function gameOf(bytes32 gameId) external view returns (Game memory) {
        return _games[gameId];
    }

    /// @notice Returns the tournament's immutable schedule and current result/cancellation status.
    function tournamentOf(bytes32 tournamentId) external view returns (Tournament memory) {
        return _tournaments[tournamentId];
    }

    /// @notice Always reverts; ownership cannot be abandoned.
    function renounceOwnership() public override onlyOwner { revert RenounceOwnershipDisabled(); }
}
