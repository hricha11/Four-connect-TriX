#!/bin/bash

echo "🚀 Setting up PvP Game Project with Hardhat + ethers v6"

# Clean up existing installations
echo "🧹 Cleaning up existing installations..."
rm -rf node_modules
rm -rf backend/node_modules
rm -f package-lock.json
rm -f backend/package-lock.json

# Install main project dependencies
echo "📦 Installing main project dependencies..."
npm install

# Install backend dependencies
echo "📦 Installing backend dependencies..."
cd backend
npm install
cd ..

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file from template..."
    cp env.example .env
    echo "⚠️  Please update .env file with your actual values!"
fi

# Compile contracts
echo "🔨 Compiling contracts..."
npx hardhat compile

echo "✅ Setup complete!"
echo ""
echo "📋 Next steps:"
echo "1. Update .env file with your actual values"
echo "2. Start local node: npm run node"
echo "3. Deploy contracts: npm run deploy"
echo "4. Run tests: npm test" 