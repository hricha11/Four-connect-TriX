// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.28;

/// @title A simple time-locked wallet contract
/// @notice Funds can be withdrawn only by the owner after a specified unlock time
contract Lock {
    /// @notice Timestamp when funds can be withdrawn
    uint public unlockTime;

    /// @notice Owner address who can withdraw after unlockTime
    address payable public owner;

    /// @notice Emitted when a withdrawal happens
    /// @param amount The amount withdrawn (in wei)
    /// @param when The block timestamp when withdrawal occurred
    event Withdrawal(uint amount, uint when);

    /// @param _unlockTime The UNIX timestamp when funds become withdrawable
    constructor(uint _unlockTime) payable {
        require(
            block.timestamp < _unlockTime,
            "Unlock time should be in the future"
        );

        unlockTime = _unlockTime;
        owner = payable(msg.sender);
    }

    /// @notice Withdraw contract balance to owner after unlockTime
    function withdraw() external {
        require(block.timestamp >= unlockTime, "You can't withdraw yet");
        require(msg.sender == owner, "You aren't the owner");

        uint balance = address(this).balance;
        require(balance > 0, "No funds to withdraw");

        emit Withdrawal(balance, block.timestamp);

        owner.transfer(balance);
    }
}
