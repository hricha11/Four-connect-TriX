// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract GameToken is ERC20, Ownable {
    address public minter;

    event Minted(address indexed to, uint256 amount);
    event MinterChanged(address indexed oldMinter, address indexed newMinter);

    constructor(string memory name_, string memory symbol_)
        ERC20(name_, symbol_)
        Ownable(msg.sender)  // <-- pass msg.sender here
    {}

    function setMinter(address _minter) external onlyOwner {
        address old = minter;
        minter = _minter;
        emit MinterChanged(old, _minter);
    }

    function mint(address to, uint256 amount) external {
        require(msg.sender == minter, "GameToken: caller is not minter");
        require(to != address(0), "GameToken: mint to zero address");
        require(amount > 0, "GameToken: amount zero");

        _mint(to, amount);
        emit Minted(to, amount);
    }
}
