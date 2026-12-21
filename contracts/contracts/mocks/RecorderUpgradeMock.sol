// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.28;

import {AntProofRecorder} from "../AntProofRecorder.sol";

/// @custom:oz-upgrades-from AntProofRecorder
/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract RecorderUpgradeMock is AntProofRecorder {
    uint256 public addedLater;

    function version() external pure returns (uint256) {
        return 2;
    }
}
