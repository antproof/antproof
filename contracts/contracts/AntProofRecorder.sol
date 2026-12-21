// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {EIP712Upgradeable} from "@openzeppelin/contracts-upgradeable/utils/cryptography/EIP712Upgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {AntProofRegistry} from "./AntProofRegistry.sol";

/// @title AntProofRecorder
/// @notice Records what was checked, by which skill version, at which block, and the digest of the result.
contract AntProofRecorder is AccessControlUpgradeable, EIP712Upgradeable, UUPSUpgradeable {
    bytes32 public constant ATTESTER_ROLE = keccak256("ATTESTER_ROLE");
    bytes32 public constant PROOF_TYPEHASH = keccak256(
        "Proof(address submitter,address target,uint64 targetChainId,uint64 inspectedBlock,bytes32 skillKey,bytes32 skillHash,bytes32 analyzer,bytes32 sourceHash,bytes32 runtimeHash,bytes32 resultDigest,uint40 verdicts,uint64 deadline)"
    );

    enum Label {
        None,
        Official,
        Community
    }

    /// @dev verdicts packs five uint8 counts: pass, fail, unknown, not applicable, error.
    struct Proof {
        address target;
        uint64 targetChainId;
        uint64 inspectedBlock;
        bytes32 skillKey;
        bytes32 skillHash;
        bytes32 analyzer;
        bytes32 sourceHash;
        bytes32 runtimeHash;
        bytes32 resultDigest;
        uint40 verdicts;
    }

    struct Entry {
        address submitter;
        uint64 recordedAt;
        Label label;
        bytes32 resultDigest;
    }

    AntProofRegistry public registry;
    uint256 public proofCount;
    mapping(bytes32 proofId => Entry) private _entries;
    mapping(bytes32 targetKey => bytes32 proofId) private _latestOfficial;

    event ProofRecorded(
        bytes32 indexed proofId, address indexed target, address indexed submitter, Label label, Proof proof
    );
    event ReceiptRecorded(address indexed agent, bytes32 indexed inputHash, bytes32 indexed outputHash, bytes32 tool);

    error InvalidProof();
    error AlreadyRecorded(bytes32 proofId);
    error SkillNotActive(bytes32 skillKey);
    error SignatureExpired();
    error InvalidAttester(address signer);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, address attester, AntProofRegistry registry_) external initializer {
        __AccessControl_init();
        __EIP712_init("AntProofRecorder", "1");
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ATTESTER_ROLE, attester);
        registry = registry_;
    }

    /// @notice Records an official proof. The analysis must be signed by the ANTPROOF attester for the caller.
    function recordOfficial(Proof calldata proof, uint64 deadline, bytes calldata signature)
        external
        returns (bytes32 proofId)
    {
        if (block.timestamp > deadline) revert SignatureExpired();
        if (!registry.isActive(proof.skillKey, proof.skillHash)) revert SkillNotActive(proof.skillKey);
        address signer = ECDSA.recover(hashProof(proof, msg.sender, deadline), signature);
        if (!hasRole(ATTESTER_ROLE, signer)) revert InvalidAttester(signer);
        proofId = _record(proof, Label.Official);
        _latestOfficial[_targetKey(proof.targetChainId, proof.target)] = proofId;
    }

    /// @notice Records a third-party proof. It always carries the Community label.
    function recordCommunity(Proof calldata proof) external returns (bytes32) {
        return _record(proof, Label.Community);
    }

    /// @notice Links an agent's input and output hashes for one tool call.
    function recordReceipt(bytes32 inputHash, bytes32 outputHash, bytes32 tool) external {
        emit ReceiptRecorded(msg.sender, inputHash, outputHash, tool);
    }

    function getProof(bytes32 proofId) external view returns (Entry memory) {
        return _entries[proofId];
    }

    function latestOfficial(uint64 targetChainId, address target) external view returns (bytes32) {
        return _latestOfficial[_targetKey(targetChainId, target)];
    }

    function hashProof(Proof calldata proof, address submitter, uint64 deadline) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(PROOF_TYPEHASH, submitter, proof, deadline)));
    }

    function _record(Proof calldata proof, Label label) private returns (bytes32 proofId) {
        if (
            proof.target == address(0) || proof.targetChainId == 0 || proof.inspectedBlock == 0
                || proof.resultDigest == bytes32(0)
        ) revert InvalidProof();
        proofId = keccak256(abi.encode(proof, label, msg.sender));
        if (_entries[proofId].label != Label.None) revert AlreadyRecorded(proofId);
        _entries[proofId] = Entry(msg.sender, uint64(block.timestamp), label, proof.resultDigest);
        unchecked {
            ++proofCount;
        }
        emit ProofRecorded(proofId, proof.target, msg.sender, label, proof);
    }

    function _targetKey(uint64 chainId, address target) private pure returns (bytes32) {
        return keccak256(abi.encode(chainId, target));
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
