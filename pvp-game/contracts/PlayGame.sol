// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

contract PlayGame is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    IERC20 public immutable gameToken; // GT (18 decimals)
    address public operator;           // backend/operator address allowed to call commitResult
    uint256 public matchTimeout;       // e.g., 24*3600 seconds

    enum Status { NONE, CREATED, STAKED, SETTLED, REFUNDED }

    struct MatchData {
        address p1;
        address p2;
        uint256 stake;   // per-player stake (in GT base units, 18 decimals)
        bool p1Staked;
        bool p2Staked;
        uint256 startTime;
        Status status;
    }

    mapping(bytes32 => MatchData) public matches;
    mapping(address => bool) public managers;

    event MatchCreated(bytes32 indexed matchId, address indexed p1, address indexed p2, uint256 stake);
    event Staked(bytes32 indexed matchId, address indexed staker);
    event Settled(bytes32 indexed matchId, address indexed winner, uint256 amount);
    event Refunded(bytes32 indexed matchId);

    modifier onlyOperator() {
        require(msg.sender == operator, "PlayGame: caller not operator");
        _;
    }

    modifier onlyOwnerOrManager() {
        require(owner() == msg.sender || managers[msg.sender], "PlayGame: not owner/manager");
        _;
    }

    // <-- Fix here: call Ownable(msg.sender) explicitly
    constructor(address gameToken_, address operator_, uint256 timeoutSeconds_)
        Ownable(msg.sender)
    {
        require(gameToken_ != address(0), "PlayGame: zero token");
        gameToken = IERC20(gameToken_);
        operator = operator_;
        matchTimeout = timeoutSeconds_;
    }

    // Manager management (owner only)
    function setManager(address mgr, bool allowed) external onlyOwner {
        managers[mgr] = allowed;
    }

    function setOperator(address op) external onlyOwner {
        operator = op;
    }

    function setMatchTimeout(uint256 t) external onlyOwner {
        matchTimeout = t;
    }

    /// @notice Create a new match (owner or manager)
    function createMatch(bytes32 matchId, address p1, address p2, uint256 stake) external onlyOwnerOrManager {
        require(matchId != bytes32(0), "PlayGame: invalid id");
        MatchData storage m = matches[matchId];
        require(m.status == Status.NONE, "PlayGame: match exists");
        require(p1 != address(0) && p2 != address(0), "PlayGame: invalid players");
        require(stake > 0, "PlayGame: zero stake");

        m.p1 = p1;
        m.p2 = p2;
        m.stake = stake;
        m.p1Staked = false;
        m.p2Staked = false;
        m.startTime = 0;
        m.status = Status.CREATED;

        emit MatchCreated(matchId, p1, p2, stake);
    }

    /// @notice Player stakes by approving GT to this contract and calling stake()
    function stake(bytes32 matchId) external nonReentrant {
        MatchData storage m = matches[matchId];
        require(m.status == Status.CREATED, "PlayGame: not creatable");
        require(m.stake > 0, "PlayGame: match not found");
        require(msg.sender == m.p1 || msg.sender == m.p2, "PlayGame: not participant");

        if (msg.sender == m.p1) {
            require(!m.p1Staked, "PlayGame: p1 already staked");
        } else {
            require(!m.p2Staked, "PlayGame: p2 already staked");
        }

        // Pull stake from caller (safeTransferFrom requires prior approval)
        gameToken.safeTransferFrom(msg.sender, address(this), m.stake);

        if (msg.sender == m.p1) {
            m.p1Staked = true;
        } else {
            m.p2Staked = true;
        }

        emit Staked(matchId, msg.sender);

        // If both staked, mark STAKED and set startTime
        if (m.p1Staked && m.p2Staked) {
            m.status = Status.STAKED;
            m.startTime = block.timestamp;
        }
    }

    /// @notice Commit result — operator only
    function commitResult(bytes32 matchId, address winner) external nonReentrant onlyOperator {
        MatchData storage m = matches[matchId];
        require(m.status == Status.STAKED, "PlayGame: match not staked");
        require(winner == m.p1 || winner == m.p2, "PlayGame: invalid winner");

        uint256 payout = m.stake * 2; // winner receives both stakes
        m.status = Status.SETTLED;    // idempotency guard before external call

        // Transfer payout
        gameToken.safeTransfer(winner, payout);

        emit Settled(matchId, winner, payout);
    }

    /// @notice Refund stakes after timeout if match not settled
    function refund(bytes32 matchId) external nonReentrant {
        MatchData storage m = matches[matchId];
        require(m.status == Status.STAKED, "PlayGame: not staked");
        require(block.timestamp >= m.startTime + matchTimeout, "PlayGame: timeout not reached");

        m.status = Status.REFUNDED; // idempotency guard

        // Return each staked amount if they staked
        if (m.p1Staked) {
            gameToken.safeTransfer(m.p1, m.stake);
        }
        if (m.p2Staked) {
            gameToken.safeTransfer(m.p2, m.stake);
        }

        emit Refunded(matchId);
    }
}
