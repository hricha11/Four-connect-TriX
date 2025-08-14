const { ethers } = require("ethers");
require("dotenv").config();

function validateAndFormatPrivateKey(privateKeyString) {
  if (!privateKeyString) {
    throw new Error("PRIVATE_KEY environment variable is not set");
  }

  // Remove any whitespace and newlines
  let cleanedKey = privateKeyString.trim().replace(/\s/g, '');
  
  // Remove 0x prefix if present
  if (cleanedKey.startsWith('0x')) {
    cleanedKey = cleanedKey.slice(2);
  }
  
  // Validate length (should be 64 hex characters)
  if (cleanedKey.length !== 64) {
    throw new Error(`Invalid private key length: ${cleanedKey.length} characters. Expected 64 hex characters.`);
  }
  
  // Validate hex format
  if (!/^[0-9a-fA-F]{64}$/.test(cleanedKey)) {
    throw new Error("Invalid private key format. Must be 64 hex characters.");
  }
  
  // Add 0x prefix back
  return `0x${cleanedKey}`;
}

function testPrivateKey() {
  try {
    console.log("🔍 Validating private key...");
    
    const privateKey = validateAndFormatPrivateKey(process.env.PRIVATE_KEY);
    console.log("✅ Private key format is valid");
    
    // Create wallet to test
    const wallet = new ethers.Wallet(privateKey);
    console.log("✅ Wallet created successfully");
    console.log("📱 Wallet address:", wallet.address);
    
    // Test with provider
    if (process.env.RPC_URL) {
      const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
      const connectedWallet = wallet.connect(provider);
      console.log("✅ Wallet connected to provider");
      
      // Test getting balance
      provider.getBalance(wallet.address).then(balance => {
        console.log("💰 Balance:", ethers.formatEther(balance), "ETH");
      }).catch(error => {
        console.log("⚠️  Could not fetch balance (network issue):", error.message);
      });
    } else {
      console.log("⚠️  RPC_URL not set, skipping provider test");
    }
    
  } catch (error) {
    console.error("❌ Private key validation failed:", error.message);
    console.log("\n💡 Common issues:");
    console.log("1. Extra spaces or newlines in .env file");
    console.log("2. Missing 0x prefix (optional but recommended)");
    console.log("3. Wrong character count (should be 64 hex characters)");
    console.log("4. Non-hex characters in the key");
    console.log("\n📝 Example of correct format:");
    console.log("PRIVATE_KEY=0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");
    console.log("or");
    console.log("PRIVATE_KEY=1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef");
  }
}

// Run validation if this file is executed directly
if (require.main === module) {
  testPrivateKey();
}

module.exports = { validateAndFormatPrivateKey, testPrivateKey };
