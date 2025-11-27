// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./interfaces/AggregatorV3Interface.sol";

/**
 * @title BaseSurvivor
 * @notice Elimination-style on-chain game based on ETH price movements
 */
contract BaseSurvivor {
    // Constants
    uint256 public constant ENTRY_FEE = 0.00007 ether; // ~$0.20
    uint256 public constant TICK_DURATION = 2 minutes;
    uint256 public constant ELIMINATION_THRESHOLD = 20; // 0.2% = 20/10000
    uint256 public constant THRESHOLD_DENOMINATOR = 10000;
    uint256 public constant MAX_TICKS = 50; // Maximum ticks per round
    uint256 public constant OWNER_FEE_PERCENTAGE = 5; // 5% owner fee
    
    // Enums
    enum Choice { UP, DOWN }
    enum RoundStatus { PENDING, ACTIVE, ENDED }
    
    // Structs
    struct Player {
        address addr;
        Choice choice;
        bool isAlive;
        uint256 joinedTick;
    }
    
    struct Round {
        uint256 id;
        uint256 startTime;
        uint256 lastTickTime;
        uint256 currentTick;
        uint256 prizePool;
        int256 lastPrice;
        RoundStatus status;
        uint256 totalPlayers;
        uint256 alivePlayers;
    }
    
    struct RoundHistory {
        uint256 id;
        uint256 totalPlayers;
        uint256 prizePool;
        address[] winners;
        uint256 winningsPerPlayer;
        uint256 endTime;
    }
    
    // State variables
    address public owner;
    AggregatorV3Interface public priceFeed;
    
    uint256 public currentRoundId;
    mapping(uint256 => Round) public rounds;
    mapping(uint256 => Player[]) public roundPlayers;
    mapping(uint256 => mapping(address => bool)) public hasJoined;
    mapping(uint256 => int256[]) public roundPriceHistory;
    
    RoundHistory[] public completedRounds;
    
    // Events
    event RoundCreated(uint256 indexed roundId, uint256 startTime);
    event PlayerJoined(uint256 indexed roundId, address indexed player, Choice choice);
    event TickResolved(uint256 indexed roundId, uint256 tick, int256 price, int256 previousPrice, uint256 survivorCount);
    event PlayerEliminated(uint256 indexed roundId, address indexed player, uint256 tick);
    event RoundEnded(uint256 indexed roundId, address[] winners, uint256 totalPrize, uint256 prizePerWinner);
    event Refunded(uint256 indexed roundId, address indexed player, uint256 amount);
    event OwnerFeeCollected(uint256 indexed roundId, uint256 amount);
    
    // Modifiers
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }
    
    modifier roundExists(uint256 roundId) {
        require(roundId <= currentRoundId && roundId > 0, "Round does not exist");
        _;
    }
    
    // Constructor
    constructor(address _priceFeed) {
        owner = msg.sender;
        priceFeed = AggregatorV3Interface(_priceFeed);
    }
    
    /**
     * @notice Create a new round
     */
    function createRound() external onlyOwner {
        require(currentRoundId == 0 || rounds[currentRoundId].status == RoundStatus.ENDED, "Current round still active");
        
        currentRoundId++;
        rounds[currentRoundId] = Round({
            id: currentRoundId,
            startTime: block.timestamp,
            lastTickTime: block.timestamp,
            currentTick: 0,
            prizePool: 0,
            lastPrice: 0,
            status: RoundStatus.PENDING,
            totalPlayers: 0,
            alivePlayers: 0
        });
        
        emit RoundCreated(currentRoundId, block.timestamp);
    }
    
    /**
     * @notice Join the current round with a choice
     */
    function joinRound(Choice _choice) external payable {
        require(currentRoundId > 0, "No active round");
        Round storage round = rounds[currentRoundId];
        require(round.status == RoundStatus.PENDING, "Round already started or ended");
        require(msg.value == ENTRY_FEE, "Incorrect entry fee");
        require(!hasJoined[currentRoundId][msg.sender], "Already joined");
        
        roundPlayers[currentRoundId].push(Player({
            addr: msg.sender,
            choice: _choice,
            isAlive: true,
            joinedTick: 0
        }));
        
        hasJoined[currentRoundId][msg.sender] = true;
        round.totalPlayers++;
        round.alivePlayers++;
        round.prizePool += msg.value;
        
        emit PlayerJoined(currentRoundId, msg.sender, _choice);
    }
    
    /**
     * @notice Start the round (owner can trigger after players join)
     */
    function startRound() external onlyOwner {
        require(currentRoundId > 0, "No round to start");
        Round storage round = rounds[currentRoundId];
        require(round.status == RoundStatus.PENDING, "Round already started");
        
        // If only one player, refund and end
        if (round.totalPlayers == 1) {
            _refundSinglePlayer(currentRoundId);
            return;
        }
        
        require(round.totalPlayers >= 2, "Need at least 2 players");
        
        // Get initial price
        round.lastPrice = _getLatestPrice();
        roundPriceHistory[currentRoundId].push(round.lastPrice);
        round.status = RoundStatus.ACTIVE;
        round.lastTickTime = block.timestamp;
    }
    
    /**
     * @notice Resolve a tick and eliminate players
     */
    function resolveTick() external onlyOwner {
        require(currentRoundId > 0, "No active round");
        Round storage round = rounds[currentRoundId];
        require(round.status == RoundStatus.ACTIVE, "Round not active");
        require(block.timestamp >= round.lastTickTime + TICK_DURATION, "Tick duration not passed");
        require(round.currentTick < MAX_TICKS, "Max ticks reached");
        
        round.currentTick++;
        
        int256 currentPrice = _getLatestPrice();
        roundPriceHistory[currentRoundId].push(currentPrice);
        int256 previousPrice = round.lastPrice;
        
        // Calculate price change percentage (basis points)
        int256 priceDiff = currentPrice - previousPrice;
        int256 changePercentage = (priceDiff * int256(THRESHOLD_DENOMINATOR)) / previousPrice;
        
        // Determine elimination
        bool eliminateDown = changePercentage > int256(ELIMINATION_THRESHOLD);
        bool eliminateUp = changePercentage < -int256(ELIMINATION_THRESHOLD);
        
        if (eliminateDown || eliminateUp) {
            _eliminatePlayers(currentRoundId, eliminateDown ? Choice.DOWN : Choice.UP);
        }
        
        round.lastPrice = currentPrice;
        round.lastTickTime = block.timestamp;
        
        emit TickResolved(currentRoundId, round.currentTick, currentPrice, previousPrice, round.alivePlayers);
        
        // Check end conditions
        if (round.alivePlayers <= 1 || round.currentTick >= MAX_TICKS) {
            _endRound(currentRoundId);
        }
    }
    
    /**
     * @notice Internal function to eliminate players
     */
    function _eliminatePlayers(uint256 roundId, Choice choiceToEliminate) internal {
        Player[] storage players = roundPlayers[roundId];
        Round storage round = rounds[roundId];
        
        for (uint256 i = 0; i < players.length; i++) {
            if (players[i].isAlive && players[i].choice == choiceToEliminate) {
                players[i].isAlive = false;
                round.alivePlayers--;
                emit PlayerEliminated(roundId, players[i].addr, round.currentTick);
            }
        }
    }
    
    /**
     * @notice Internal function to end round and distribute prizes
     */
    function _endRound(uint256 roundId) internal {
        Round storage round = rounds[roundId];
        round.status = RoundStatus.ENDED;
        
        address[] memory winners = _getSurvivors(roundId);
        uint256 prizePool = round.prizePool;
        
        // Calculate owner fee
        uint256 ownerFee = (prizePool * OWNER_FEE_PERCENTAGE) / 100;
        uint256 netPrize = prizePool - ownerFee;
        
        uint256 prizePerWinner = 0;
        if (winners.length > 0) {
            prizePerWinner = netPrize / winners.length;
            
            // Distribute prizes
            for (uint256 i = 0; i < winners.length; i++) {
                _safeTransfer(winners[i], prizePerWinner);
            }
        }
        
        // Transfer owner fee
        if (ownerFee > 0) {
            _safeTransfer(owner, ownerFee);
            emit OwnerFeeCollected(roundId, ownerFee);
        }
        
        // Store history
        completedRounds.push(RoundHistory({
            id: roundId,
            totalPlayers: round.totalPlayers,
            prizePool: prizePool,
            winners: winners,
            winningsPerPlayer: prizePerWinner,
            endTime: block.timestamp
        }));
        
        emit RoundEnded(roundId, winners, prizePool, prizePerWinner);
        
        // Automatically create next round
        _createNextRound();
    }
    
    /**
     * @notice Refund single player
     */
    function _refundSinglePlayer(uint256 roundId) internal {
        Round storage round = rounds[roundId];
        Player[] storage players = roundPlayers[roundId];
        
        require(players.length == 1, "Not single player");
        
        address player = players[0].addr;
        uint256 refundAmount = round.prizePool;
        
        round.status = RoundStatus.ENDED;
        _safeTransfer(player, refundAmount);
        
        emit Refunded(roundId, player, refundAmount);
        
        // Store in history with no winners
        address[] memory emptyWinners = new address[](0);
        completedRounds.push(RoundHistory({
            id: roundId,
            totalPlayers: 1,
            prizePool: refundAmount,
            winners: emptyWinners,
            winningsPerPlayer: 0,
            endTime: block.timestamp
        }));
        
        // Automatically create next round
        _createNextRound();
    }
    
    /**
     * @notice Safe transfer with fallback
     */
    function _safeTransfer(address to, uint256 amount) internal {
        (bool success, ) = payable(to).call{value: amount}("");
        require(success, "Transfer failed");
    }
    
    /**
     * @notice Internal function to create next round automatically
     */
    function _createNextRound() internal {
        currentRoundId++;
        rounds[currentRoundId] = Round({
            id: currentRoundId,
            startTime: block.timestamp,
            lastTickTime: block.timestamp,
            currentTick: 0,
            prizePool: 0,
            lastPrice: 0,
            status: RoundStatus.PENDING,
            totalPlayers: 0,
            alivePlayers: 0
        });
        
        emit RoundCreated(currentRoundId, block.timestamp);
    }
    
    /**
     * @notice Get latest price from Chainlink
     */
    function _getLatestPrice() internal view returns (int256) {
        (, int256 price, , , ) = priceFeed.latestRoundData();
        require(price > 0, "Invalid price");
        return price;
    }
    
    /**
     * @notice Get current round survivors
     */
    function _getSurvivors(uint256 roundId) internal view returns (address[] memory) {
        Player[] storage players = roundPlayers[roundId];
        Round storage round = rounds[roundId];
        
        address[] memory survivors = new address[](round.alivePlayers);
        uint256 index = 0;
        
        for (uint256 i = 0; i < players.length; i++) {
            if (players[i].isAlive) {
                survivors[index] = players[i].addr;
                index++;
            }
        }
        
        return survivors;
    }
    
    // View functions
    
    /**
     * @notice Get current round info
     */
    function getCurrentRound() external view returns (Round memory) {
        require(currentRoundId > 0, "No round created");
        return rounds[currentRoundId];
    }
    
    /**
     * @notice Get players for a round
     */
    function getRoundPlayers(uint256 roundId) external view roundExists(roundId) returns (Player[] memory) {
        return roundPlayers[roundId];
    }
    
    /**
     * @notice Get survivors for a round
     */
    function getSurvivors(uint256 roundId) external view roundExists(roundId) returns (address[] memory) {
        return _getSurvivors(roundId);
    }
    
    /**
     * @notice Get price history for a round
     */
    function getPriceHistory(uint256 roundId) external view roundExists(roundId) returns (int256[] memory) {
        return roundPriceHistory[roundId];
    }
    
    /**
     * @notice Get completed rounds count
     */
    function getCompletedRoundsCount() external view returns (uint256) {
        return completedRounds.length;
    }
    
    /**
     * @notice Get round history
     */
    function getRoundHistory(uint256 index) external view returns (RoundHistory memory) {
        require(index < completedRounds.length, "Index out of bounds");
        return completedRounds[index];
    }
    
    /**
     * @notice Get latest ETH price
     */
    function getLatestPrice() external view returns (int256) {
        return _getLatestPrice();
    }
    
    /**
     * @notice Check if player joined round
     */
    function hasPlayerJoined(uint256 roundId, address player) external view returns (bool) {
        return hasJoined[roundId][player];
    }
    
    /**
     * @notice Emergency withdrawal (only if no active rounds)
     */
    function emergencyWithdraw() external onlyOwner {
        require(currentRoundId == 0 || rounds[currentRoundId].status == RoundStatus.ENDED, "Active round exists");
        uint256 balance = address(this).balance;
        require(balance > 0, "No balance");
        _safeTransfer(owner, balance);
    }
    
    /**
     * @notice Update price feed address
     */
    function updatePriceFeed(address _newPriceFeed) external onlyOwner {
        require(_newPriceFeed != address(0), "Invalid address");
        priceFeed = AggregatorV3Interface(_newPriceFeed);
    }
    
    /**
     * @notice Transfer ownership
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid address");
        owner = newOwner;
    }
    
    receive() external payable {}
}
