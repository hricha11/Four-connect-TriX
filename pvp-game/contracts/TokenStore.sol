// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

interface IGameToken {
    function mint(address to, uint256 amount) external;
}

contract TokenStore is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    /// @notice USDT token (assumed 6 decimals)
    IERC20 public immutable usdt;

    /// @notice GameToken contract (GT, 18 decimals)
    IGameToken public immutable gameToken;

    /// @notice GT units per 1 USDT, expressed in GT's base units (i.e., 1 GT == 1e18)
    /// Example: if gtPerUsdt = 1e18, then 1 USDT → 1 GT
    uint256 public gtPerUsdt;

    event Purchase(address indexed buyer, uint256 usdtAmount, uint256 gtOut);
    event Withdraw(address indexed to, uint256 amount);
    event GtPerUsdtUpdated(uint256 oldVal, uint256 newVal);

    // <-- Fix here: call Ownable(msg.sender) explicitly
    constructor(address usdt_, address gameToken_, uint256 gtPerUsdt_)
        Ownable(msg.sender)
    {
        require(usdt_ != address(0) && gameToken_ != address(0), "TokenStore: zero address");
        usdt = IERC20(usdt_);
        gameToken = IGameToken(gameToken_);
        gtPerUsdt = gtPerUsdt_;
    }

    /// @notice Buy GT by sending USDT (buyer must `approve` TokenStore to pull USDT)
    /// @param usdtAmount amount in USDT token units (6 decimals). e.g., 1 USDT = 1_000_000
    function buy(uint256 usdtAmount) external nonReentrant {
        require(usdtAmount > 0, "TokenStore: zero amount");

        // Effects: compute amount of GT to mint
        // gtOut = usdtAmount * gtPerUsdt / 1e6
        // Keep multiplication before division to reduce precision loss (uint256 safe with 1e18 scale)
        uint256 gtOut = (usdtAmount * gtPerUsdt) / 1e6;
        require(gtOut > 0, "TokenStore: insufficient USDT for GT");

        // Interaction: pull USDT from buyer (CEI satisfied)
        usdt.safeTransferFrom(msg.sender, address(this), usdtAmount);

        // Interaction: mint GT to buyer
        gameToken.mint(msg.sender, gtOut);

        emit Purchase(msg.sender, usdtAmount, gtOut);
    }

    /// @notice Owner-only withdrawal of accumulated USDT from contract
    function withdrawUSDT(address to, uint256 amount) external onlyOwner {
        require(to != address(0), "TokenStore: zero address");
        usdt.safeTransfer(to, amount);
        emit Withdraw(to, amount);
    }

    /// @notice Update GT per USDT rate if needed
    function setGtPerUsdt(uint256 newVal) external onlyOwner {
        emit GtPerUsdtUpdated(gtPerUsdt, newVal);
        gtPerUsdt = newVal;
    }
}
