import { Network, Alchemy } from "alchemy-sdk";
import dotenv from "dotenv";

dotenv.config();

const settings = {
  apiKey: process.env.ALCHEMY_API_KEY,   // Store your key in .env for security
  network: Network.ETH_MAINNET,          // or Network.SEPOLIA for testnet
};

const alchemy = new Alchemy(settings);

export default alchemy;
