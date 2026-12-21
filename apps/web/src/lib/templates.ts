export const TEMPLATES = [
  {
    name: "Fixed supply token",
    note: "Mints once in the constructor. Passes every supply, control and upgrade rule.",
    contract: "FixedToken",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract FixedToken is ERC20 {
    constructor(string memory name_, string memory symbol_, uint256 supply)
        ERC20(name_, symbol_)
    {
        _mint(msg.sender, supply * 1e18);
    }
}
`,
  },
  {
    name: "Capped token",
    note: "An owner can mint up to a fixed cap. Watch how the supply rule names the function.",
    contract: "CappedToken",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract CappedToken is ERC20, Ownable {
    uint256 public constant CAP = 1_000_000e18;

    error CapReached();

    constructor() ERC20("Capped", "CAP") Ownable(msg.sender) {}

    function mint(address to, uint256 amount) external onlyOwner {
        if (totalSupply() + amount > CAP) revert CapReached();
        _mint(to, amount);
    }
}
`,
  },
  {
    name: "Timelocked vault",
    note: "ETH that nobody can move before the unlock time, the owner included.",
    contract: "TimeVault",
    source: `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract TimeVault {
    address public immutable beneficiary;
    uint256 public immutable unlockAt;

    error StillLocked(uint256 unlockAt);
    error TransferFailed();

    constructor(address beneficiary_, uint256 lockSeconds) payable {
        beneficiary = beneficiary_;
        unlockAt = block.timestamp + lockSeconds;
    }

    receive() external payable {}

    function release() external {
        if (block.timestamp < unlockAt) revert StillLocked(unlockAt);
        (bool ok,) = beneficiary.call{value: address(this).balance}("");
        if (!ok) revert TransferFailed();
    }
}
`,
  },
] as const;
