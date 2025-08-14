const { ethers } = require("ethers");
require("dotenv").config();

async function testWalletCreation() {
  try {
    console.log("🧪 Testing wallet creation...");
    
    // Test with a sample private key (for testing only - never use in production!)
    const samplePrivateKey = "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef";
    
    console.log("1. Testing with sample private key...");
    const sampleWallet = new ethers.Wallet(samplePrivateKey);
    console.log("✅ Sample wallet created:", sampleWallet.address);
    
    // Test with environment variable if available
    if (process.env.PRIVATE_KEY) {
      console.log("\n2. Testing with environment variable...");
      
      // Clean the private key
      let cleanedKey = process.env.PRIVATE_KEY.trim().replace(/\s/g, '');
      if (cleanedKey.startsWith('0x')) {
        cleanedKey = cleanedKey.slice(2);
      }
      cleanedKey = `0x${cleanedKey}`;
      
      const envWallet = new ethers.Wallet(cleanedKey);
      console.log("✅ Environment wallet created:", envWallet.address);
      
      // Test provider connection if RPC_URL is available
      if (process.env.RPC_URL) {
        console.log("\n3. Testing provider connection...");
        const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
        const connectedWallet = envWallet.connect(provider);
        console.log("✅ Wallet connected to provider");
        
        try {
          const balance = await provider.getBalance(envWallet.address);
          console.log("💰 Balance:", ethers.formatEther(balance), "ETH");
        } catch (error) {
          console.log("⚠️  Could not fetch balance:", error.message);
        }
      }
    } else {
      console.log("\n⚠️  PRIVATE_KEY not found in environment variables");
    }
    
    console.log("\n✅ All tests completed successfully!");
    
  } catch (error) {
    console.error("❌ Test failed:", error.message);
    console.log("\n💡 Debugging tips:");
    console.log("1. Check your .env file format");
    console.log("2. Ensure no extra spaces or newlines");
    console.log("3. Verify private key is exactly 64 hex characters");
    console.log("4. Try running: npm run validate");
  }
}

testWalletCreation();

