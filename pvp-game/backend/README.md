# Backend Setup Guide

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up environment variables:**
   ```bash
   cp env.example .env
   # Edit .env with your actual values
   ```

3. **Validate your setup:**
   ```bash
   npm run validate
   ```

4. **Start the server:**
   ```bash
   npm start
   # or for development with auto-restart:
   npm run dev
   ```

## Environment Variables

### Required Variables

- `PRIVATE_KEY`: Your wallet's private key (64 hex characters)
- `RPC_URL`: Ethereum RPC endpoint
- `GAMETOKEN_ADDRESS`: Deployed GameToken contract address
- `TOKENSTORE_ADDRESS`: Deployed TokenStore contract address
- `PLAYGAME_ADDRESS`: Deployed PlayGame contract address

### Optional Variables

- `PORT`: Server port (default: 3000)

## Private Key Format

Your private key should be:
- **64 hex characters** (32 bytes)
- **With or without `0x` prefix**
- **No spaces or newlines**

### Examples of Correct Format:

```bash
# With 0x prefix (recommended)
PRIVATE_KEY=0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef

# Without 0x prefix (also works)
PRIVATE_KEY=1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef
```

### Common Issues and Solutions

#### 1. "Invalid private key" Error

**Problem:** Extra spaces, newlines, or wrong format in `.env` file

**Solution:**
```bash
# Check your .env file - make sure there are no spaces around the = sign
PRIVATE_KEY=0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef

# NOT like this:
PRIVATE_KEY = 0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef
PRIVATE_KEY=0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef
```

#### 2. Wrong Character Count

**Problem:** Private key is not exactly 64 hex characters

**Solution:** Count your characters and ensure it's exactly 64 hex characters (with or without 0x prefix)

#### 3. Non-hex Characters

**Problem:** Private key contains non-hex characters (g-z, G-Z, or special characters)

**Solution:** Ensure only characters 0-9 and a-f (or A-F) are used

## Validation

Run the validation script to check your setup:

```bash
npm run validate
```

This will:
- ✅ Validate private key format
- ✅ Create a wallet instance
- ✅ Test connection to RPC provider
- ✅ Check wallet balance (if RPC is available)

## API Endpoints

- `GET /health` - Health check
- `GET /purchase?amount=USDT` - Purchase GameTokens
- `POST /match/start` - Start a match
- `POST /match/result` - Commit match result

## Troubleshooting

### Network Connection Issues

1. **Check RPC URL:**
   ```bash
   # For local Hardhat node
   RPC_URL=http://127.0.0.1:8545
   
   # For Sepolia testnet
   RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY
   ```

2. **Start local Hardhat node:**
   ```bash
   # In the main project directory
   npm run node
   ```

### Contract Address Issues

1. **Deploy contracts first:**
   ```bash
   # In the main project directory
   npm run deploy
   ```

2. **Update .env with deployed addresses**

### Permission Issues

Make sure your wallet has:
- ETH for gas fees
- Required permissions on contracts (if applicable)

## Security Notes

⚠️ **Never commit your `.env` file to version control!**

- Add `.env` to your `.gitignore` file
- Use `.env.example` for templates
- Keep your private key secure and never share it

