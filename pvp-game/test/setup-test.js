const { ethers } = require("hardhat");
const { expect } = require("chai");

describe("Setup Verification", function () {
  it("Should have ethers v6 working correctly", async function () {
    // Test ethers v6 functionality
    const [deployer] = await ethers.getSigners();
    expect(deployer.address).to.be.a("string");
    expect(deployer.address).to.match(/^0x[a-fA-F0-9]{40}$/);
  });

  it("Should be able to get contract factory", async function () {
    // Test contract factory creation
    const MockUSDT = await ethers.getContractFactory("MockUSDT");
    expect(MockUSDT).to.be.an("object");
  });

  it("Should parse units correctly", async function () {
    // Test ethers v6 parseUnits
    const amount = ethers.parseUnits("1.5", 18);
    expect(amount).to.equal(ethers.parseUnits("1500000000000000000", 0));
  });

  it("Should format units correctly", async function () {
    // Test ethers v6 formatUnits
    const amount = ethers.parseUnits("1.5", 18);
    const formatted = ethers.formatUnits(amount, 18);
    expect(formatted).to.equal("1.5");
  });
}); 