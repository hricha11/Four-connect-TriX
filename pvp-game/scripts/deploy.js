const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await deployer.provider.getBalance(deployer.address)).toString());

  // Deploy MockUSDT (ERC20 with 6 decimals, mock token)
  const MockUSDT = await ethers.getContractFactory("MockUSDT");
  const mockUsdt = await MockUSDT.deploy();
  await mockUsdt.waitForDeployment();
  const mockUsdtAddress = await mockUsdt.getAddress();
  console.log("MockUSDT deployed at:", mockUsdtAddress);

  // Deploy GameToken (ERC20 with 18 decimals, mintable by minter role)
  const GameToken = await ethers.getContractFactory("GameToken");
  const gameToken = await GameToken.deploy("GameToken", "GT");
  await gameToken.waitForDeployment();
  const gameTokenAddress = await gameToken.getAddress();
  console.log("GameToken deployed at:", gameTokenAddress);

  // Deploy TokenStore, passing addresses and rate (1 GT per USDT)
  const TokenStore = await ethers.getContractFactory("TokenStore");
  const tokenStore = await TokenStore.deploy(
    mockUsdtAddress,
    gameTokenAddress,
    ethers.parseUnits("1", 18) // 1 GT per 1 USDT
  );
  await tokenStore.waitForDeployment();
  const tokenStoreAddress = await tokenStore.getAddress();
  console.log("TokenStore deployed at:", tokenStoreAddress);

  // Set TokenStore as minter in GameToken
  const tx = await gameToken.setMinter(tokenStoreAddress);
  await tx.wait();
  console.log("Set TokenStore as minter in GameToken");

  // Deploy Arena contract (enhanced version with EIP-712 support)
  const operator = deployer.address; // backend/operator address
  const Arena = await ethers.getContractFactory("Arena");
  const arena = await Arena.deploy(gameTokenAddress, operator, 86400); // 24h timeout
  await arena.waitForDeployment();
  const arenaAddress = await arena.getAddress();
  console.log("Arena deployed at:", arenaAddress);

  console.log("\n=== Deployment Summary ===");
  console.log("MockUSDT:", mockUsdtAddress);
  console.log("GameToken:", gameTokenAddress);
  console.log("TokenStore:", tokenStoreAddress);
  console.log("Arena:", arenaAddress);
  console.log("Operator:", operator);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
