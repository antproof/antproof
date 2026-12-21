// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {AccessControlUpgradeable} from "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts/proxy/utils/UUPSUpgradeable.sol";

/// @title AntProofRegistry
/// @notice Public record of every ANTPROOF skill version and the hash of its content.
contract AntProofRegistry is AccessControlUpgradeable, UUPSUpgradeable {
    bytes32 public constant PUBLISHER_ROLE = keccak256("PUBLISHER_ROLE");

    struct Skill {
        bytes32 contentHash;
        uint64 publishedAt;
        bool active;
    }

    mapping(bytes32 skillKey => Skill) private _skills;

    event SkillPublished(bytes32 indexed skillKey, string skillId, string version, bytes32 contentHash);
    event SkillStatusChanged(bytes32 indexed skillKey, bool active);

    error SkillAlreadyPublished(bytes32 skillKey);
    error SkillNotFound(bytes32 skillKey);
    error EmptyHash();

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address admin, address publisher) external initializer {
        __AccessControl_init();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PUBLISHER_ROLE, publisher);
    }

    /// @notice Publishes a skill version. A published hash can never be replaced.
    function publishSkill(string calldata skillId, string calldata version, bytes32 contentHash)
        external
        onlyRole(PUBLISHER_ROLE)
        returns (bytes32 key)
    {
        if (contentHash == bytes32(0)) revert EmptyHash();
        key = skillKey(skillId, version);
        if (_skills[key].publishedAt != 0) revert SkillAlreadyPublished(key);
        _skills[key] = Skill(contentHash, uint64(block.timestamp), true);
        emit SkillPublished(key, skillId, version, contentHash);
    }

    function setSkillStatus(bytes32 key, bool active) external onlyRole(PUBLISHER_ROLE) {
        if (_skills[key].publishedAt == 0) revert SkillNotFound(key);
        _skills[key].active = active;
        emit SkillStatusChanged(key, active);
    }

    function getSkill(bytes32 key) external view returns (Skill memory) {
        return _skills[key];
    }

    function isActive(bytes32 key, bytes32 contentHash) external view returns (bool) {
        Skill storage skill = _skills[key];
        return skill.active && skill.contentHash == contentHash;
    }

    function skillKey(string calldata skillId, string calldata version) public pure returns (bytes32) {
        return keccak256(abi.encode(skillId, version));
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
