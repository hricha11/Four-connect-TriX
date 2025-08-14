require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const { ethers } = require("ethers");
const { Server } = require("socket.io");
const { MongoClient } = require("mongodb");
const { v4: uuidv4 } = require("uuid");
const crypto = require("crypto");
const http = require("http");

// Load ABIs
const GameTokenABI = require("./abis/GameToken.json");
const TokenStoreABI = require("./abis/TokenStore.json");
const ArenaABI = require("./abis/Arena.json");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(bodyParser.json());

// MongoDB connection
let db;
const connectDB = async () => {
  try {
    const client = new MongoClient(process.env.MONGODB_URI || "mongodb://localhost:27017");
    await client.connect();
    db = client.db("connectfour-arena");
    console.log("✅ MongoDB connected");
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error);
    process.exit(1);
  }
};

// Private key validation and formatting function
function validateAndFormatPrivateKey(privateKeyString) {
  if (!privateKeyString) {
    throw new Error("PRIVATE_KEY environment variable is not set");
  }

  let cleanedKey = privateKeyString.trim().replace(/\s/g, '');
  
  if (cleanedKey.startsWith('0x')) {
    cleanedKey = cleanedKey.slice(2);
  }
  
  if (cleanedKey.length !== 64) {
    throw new Error(`Invalid private key length: ${cleanedKey.length} characters. Expected 64 hex characters.`);
  }
  
  if (!/^[0-9a-fA-F]{64}$/.test(cleanedKey)) {
    throw new Error("Invalid private key format. Must be 64 hex characters.");
  }
  
  return `0x${cleanedKey}`;
}

// Setup ethers provider and wallet
let provider, wallet, gameToken, tokenStore, arena;

try {
  if (!process.env.RPC_URL) {
    throw new Error("RPC_URL environment variable is not set");
  }
  
  provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
  const privateKey = validateAndFormatPrivateKey(process.env.PRIVATE_KEY);
  wallet = new ethers.Wallet(privateKey, provider);
  
  console.log("✅ Wallet created successfully");
  console.log("📱 Wallet address:", wallet.address);
  
  // Validate contract addresses
  const requiredEnvVars = [
    'GAMETOKEN_ADDRESS',
    'TOKENSTORE_ADDRESS', 
    'ARENA_ADDRESS'
  ];
  
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`${envVar} environment variable is not set`);
    }
    
    try {
      ethers.getAddress(process.env[envVar]);
    } catch (error) {
      throw new Error(`Invalid ${envVar}: ${process.env[envVar]}`);
    }
  }
  
  // Instantiate contracts
  gameToken = new ethers.Contract(process.env.GAMETOKEN_ADDRESS, GameTokenABI, wallet);
  tokenStore = new ethers.Contract(process.env.TOKENSTORE_ADDRESS, TokenStoreABI, wallet);
  arena = new ethers.Contract(process.env.ARENA_ADDRESS, ArenaABI, wallet);
  
  console.log("✅ Contracts instantiated successfully");
  
} catch (error) {
  console.error("❌ Setup failed:", error.message);
  process.exit(1);
}

// Matchmaking system
const matchmakingQueue = new Map(); // stakeAmount -> [players]
const activeMatches = new Map(); // matchId -> matchData
const playerSessions = new Map(); // playerAddress -> socketId

// EIP-712 signing for game results
function signGameResult(matchId, winner, nonce) {
  const domain = {
    name: "ConnectFour Arena",
    version: "1",
    chainId: 80002, // Polygon Amoy
    verifyingContract: process.env.ARENA_ADDRESS
  };

  const types = {
    GameResult: [
      { name: "matchId", type: "bytes32" },
      { name: "winner", type: "address" },
      { name: "nonce", type: "uint256" }
    ]
  };

  const value = {
    matchId: matchId,
    winner: winner,
    nonce: nonce
  };

  return wallet.signTypedData(domain, types, value);
}

// API Routes

// POST /api/buy - Prepare buy transaction
app.post("/api/buy", async (req, res) => {
  try {
    const { usdtAmount } = req.body;
    if (!usdtAmount) return res.status(400).json({ error: "Missing usdtAmount" });

    // Get current USDT allowance
    const mockUsdtAddress = await tokenStore.usdt();
    const mockUsdt = new ethers.Contract(mockUsdtAddress, [
      "function allowance(address owner, address spender) view returns (uint256)",
      "function approve(address spender, uint256 amount) returns (bool)"
    ], wallet);

    const allowance = await mockUsdt.allowance(wallet.address, await tokenStore.getAddress());
    const requiredAmount = ethers.parseUnits(usdtAmount, 6);

    let transactions = [];

    // If approval needed
    if (allowance < requiredAmount) {
      const approveTx = await mockUsdt.approve.populateTransaction(await tokenStore.getAddress(), requiredAmount);
      transactions.push({
        to: mockUsdtAddress,
        data: approveTx.data,
        value: "0x0"
      });
    }

    // Buy transaction
    const buyTx = await tokenStore.buy.populateTransaction(requiredAmount);
    transactions.push({
      to: await tokenStore.getAddress(),
      data: buyTx.data,
      value: "0x0"
    });

    res.json({ transactions });
  } catch (error) {
    console.error("Buy error:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/queue - Join matchmaking queue
app.post("/api/queue", async (req, res) => {
  try {
    const { playerAddress, stakeAmount, socketId } = req.body;
    if (!playerAddress || !stakeAmount || !socketId) {
      return res.status(400).json({ error: "Missing parameters" });
    }

    const stakeWei = ethers.parseUnits(stakeAmount, 18);
    
    // Check if player has enough GT
    const balance = await gameToken.balanceOf(playerAddress);
    if (balance < stakeWei) {
      return res.status(400).json({ error: "Insufficient GT balance" });
    }

    // Add to queue
    if (!matchmakingQueue.has(stakeWei.toString())) {
      matchmakingQueue.set(stakeWei.toString(), []);
    }
    
    const queue = matchmakingQueue.get(stakeWei.toString());
    queue.push({ address: playerAddress, socketId });

    // Try to match players
    if (queue.length >= 2) {
      const player1 = queue.shift();
      const player2 = queue.shift();
      
      const matchId = ethers.keccak256(ethers.toUtf8Bytes(uuidv4()));
      
      // Create match on blockchain
      const tx = await arena.createMatch(matchId, player1.address, player2.address, stakeWei);
      await tx.wait();

      // Store match data
      const matchData = {
        matchId,
        player1: player1.address,
        player2: player2.address,
        stake: stakeWei.toString(),
        status: "CREATED",
        createdAt: new Date(),
        txHash: tx.hash
      };

      activeMatches.set(matchId, matchData);
      playerSessions.set(player1.address, player1.socketId);
      playerSessions.set(player2.address, player2.socketId);

      // Notify players
      io.to(player1.socketId).emit("matchFound", { matchId, opponent: player2.address, stake: stakeAmount });
      io.to(player2.socketId).emit("matchFound", { matchId, opponent: player1.address, stake: stakeAmount });

      // Save to database
      await db.collection("matches").insertOne(matchData);

      res.json({ matchId, status: "matched" });
    } else {
      res.json({ status: "queued" });
    }
  } catch (error) {
    console.error("Queue error:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/stake - Stake GT for match
app.post("/api/stake", async (req, res) => {
  try {
    const { matchId, playerAddress } = req.body;
    if (!matchId || !playerAddress) {
      return res.status(400).json({ error: "Missing parameters" });
    }

    const matchData = activeMatches.get(matchId);
    if (!matchData) {
      return res.status(404).json({ error: "Match not found" });
    }

    // Stake on blockchain
    const tx = await arena.stake(matchId);
    await tx.wait();

    // Update match status
    matchData.status = "STAKED";
    matchData.stakeTxHash = tx.hash;

    // Notify both players
    const socket1 = playerSessions.get(matchData.player1);
    const socket2 = playerSessions.get(matchData.player2);
    
    if (socket1) io.to(socket1).emit("gameReady", { matchId });
    if (socket2) io.to(socket2).emit("gameReady", { matchId });

    // Save to database
    await db.collection("matches").updateOne(
      { matchId },
      { $set: { status: "STAKED", stakeTxHash: tx.hash } }
    );

    res.json({ success: true, txHash: tx.hash });
  } catch (error) {
    console.error("Stake error:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/result - Finalize game result with EIP-712 signature
app.post("/api/result", async (req, res) => {
  try {
    const { matchId, winner } = req.body;
    if (!matchId || !winner) {
      return res.status(400).json({ error: "Missing parameters" });
    }

    const matchData = activeMatches.get(matchId);
    if (!matchData) {
      return res.status(404).json({ error: "Match not found" });
    }

    // Get match nonce from blockchain
    const matchInfo = await arena.getMatch(matchId);
    const nonce = matchInfo[7]; // nonce is the 8th return value

    // Sign the result
    const signature = signGameResult(matchId, winner, nonce);

    // Commit result with signature
    const tx = await arena.commitResultWithSignature(matchId, winner, signature);
    await tx.wait();

    // Update match data
    matchData.status = "SETTLED";
    matchData.winner = winner;
    matchData.settleTxHash = tx.hash;

    // Notify players
    const socket1 = playerSessions.get(matchData.player1);
    const socket2 = playerSessions.get(matchData.player2);
    
    if (socket1) io.to(socket1).emit("gameEnded", { matchId, winner, txHash: tx.hash });
    if (socket2) io.to(socket2).emit("gameEnded", { matchId, winner, txHash: tx.hash });

    // Save to database
    await db.collection("matches").updateOne(
      { matchId },
      { $set: { status: "SETTLED", winner, settleTxHash: tx.hash } }
    );

    res.json({ success: true, txHash: tx.hash });
  } catch (error) {
    console.error("Result error:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/record - Record transaction
app.post("/api/record", async (req, res) => {
  try {
    const { matchId, txHash, type, playerAddress } = req.body;
    
    await db.collection("transactions").insertOne({
      matchId,
      txHash,
      type,
      playerAddress,
      timestamp: new Date()
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Record error:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/matches - Get player's matches
app.get("/api/matches/:playerAddress", async (req, res) => {
  try {
    const { playerAddress } = req.params;
    
    const matches = await db.collection("matches").find({
      $or: [{ player1: playerAddress }, { player2: playerAddress }]
    }).sort({ createdAt: -1 }).toArray();

    res.json(matches);
  } catch (error) {
    console.error("Get matches error:", error);
    res.status(500).json({ error: error.message });
  }
});

// WebSocket handling
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  socket.on("joinGame", (data) => {
    const { matchId, playerAddress } = data;
    socket.join(matchId);
    playerSessions.set(playerAddress, socket.id);
  });

  socket.on("gameMove", (data) => {
    const { matchId, column, playerAddress } = data;
    socket.to(matchId).emit("opponentMove", { column, playerAddress });
  });

  socket.on("gameWin", (data) => {
    const { matchId, winner } = data;
    socket.to(matchId).emit("gameLost", { winner });
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
    // Remove from sessions
    for (const [address, socketId] of playerSessions.entries()) {
      if (socketId === socket.id) {
        playerSessions.delete(address);
        break;
      }
    }
  });
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ 
    status: "healthy", 
    walletAddress: wallet.address,
    network: provider.network?.name || "unknown",
    queueSize: matchmakingQueue.size,
    activeMatches: activeMatches.size
  });
});

// Start server
const PORT = process.env.PORT || 3000;

async function startServer() {
  await connectDB();
  
  server.listen(PORT, () => {
    console.log(`🚀 Backend listening on port ${PORT}`);
    console.log(`🌐 Health check: http://localhost:${PORT}/health`);
    console.log(`🔌 WebSocket ready on ws://localhost:${PORT}`);
  });
}

startServer().catch(console.error);
