import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import io from 'socket.io-client';
import WalletConnect from './components/WalletConnect';
import TokenBalances from './components/TokenBalances';
import BuyTokens from './components/BuyTokens';
import Matchmaking from './components/Matchmaking';
import ConnectFourGame from './components/ConnectFourGame';
import TransactionHistory from './components/TransactionHistory';
import './App.css';

function App() {
  const [account, setAccount] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [socket, setSocket] = useState(null);
  const [gameState, setGameState] = useState('wallet'); // wallet, lobby, game, history
  const [currentMatch, setCurrentMatch] = useState(null);
  const [balances, setBalances] = useState({ usdt: '0', gt: '0' });
  const [transactions, setTransactions] = useState([]);

  // Contract addresses (will be updated after deployment)
  const CONTRACT_ADDRESSES = {
    gameToken: process.env.REACT_APP_GAMETOKEN_ADDRESS || '0x...',
    tokenStore: process.env.REACT_APP_TOKENSTORE_ADDRESS || '0x...',
    arena: process.env.REACT_APP_ARENA_ADDRESS || '0x...',
    mockUsdt: process.env.REACT_APP_MOCKUSDT_ADDRESS || '0x...'
  };

  // Connect wallet
  const connectWallet = async () => {
    try {
      if (typeof window.ethereum !== 'undefined') {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const accounts = await provider.send("eth_requestAccounts", []);
        const signer = await provider.getSigner();
        
        setProvider(provider);
        setSigner(signer);
        setAccount(accounts[0]);
        setGameState('lobby');
        
        // Connect to WebSocket
        const socket = io('http://localhost:3000');
        setSocket(socket);
        
        // Load balances
        await loadBalances(accounts[0]);
        
        console.log('Wallet connected:', accounts[0]);
      } else {
        alert('Please install MetaMask!');
      }
    } catch (error) {
      console.error('Error connecting wallet:', error);
      alert('Failed to connect wallet');
    }
  };

  // Load token balances
  const loadBalances = async (address) => {
    try {
      // Mock USDT balance (6 decimals)
      const mockUsdtContract = new ethers.Contract(CONTRACT_ADDRESSES.mockUsdt, [
        'function balanceOf(address) view returns (uint256)',
        'function decimals() view returns (uint8)'
      ], provider);
      
      const usdtBalance = await mockUsdtContract.balanceOf(address);
      const usdtDecimals = await mockUsdtContract.decimals();
      
      // Game Token balance (18 decimals)
      const gameTokenContract = new ethers.Contract(CONTRACT_ADDRESSES.gameToken, [
        'function balanceOf(address) view returns (uint256)',
        'function decimals() view returns (uint8)'
      ], provider);
      
      const gtBalance = await gameTokenContract.balanceOf(address);
      const gtDecimals = await gameTokenContract.decimals();
      
      setBalances({
        usdt: ethers.formatUnits(usdtBalance, usdtDecimals),
        gt: ethers.formatUnits(gtBalance, gtDecimals)
      });
    } catch (error) {
      console.error('Error loading balances:', error);
    }
  };

  // Handle match found
  const handleMatchFound = (matchData) => {
    setCurrentMatch(matchData);
    setGameState('game');
  };

  // Handle game end
  const handleGameEnd = (result) => {
    setCurrentMatch(null);
    setGameState('history');
    // Reload balances after game
    loadBalances(account);
  };

  // Load transaction history
  const loadTransactionHistory = async () => {
    try {
      const response = await fetch(`/api/matches/${account}`);
      const matches = await response.json();
      setTransactions(matches);
    } catch (error) {
      console.error('Error loading transaction history:', error);
    }
  };

  useEffect(() => {
    if (account && gameState === 'history') {
      loadTransactionHistory();
    }
  }, [account, gameState]);

  useEffect(() => {
    if (socket) {
      socket.on('matchFound', handleMatchFound);
      socket.on('gameEnded', handleGameEnd);
      
      return () => {
        socket.off('matchFound');
        socket.off('gameEnded');
      };
    }
  }, [socket]);

  const renderContent = () => {
    switch (gameState) {
      case 'wallet':
        return <WalletConnect onConnect={connectWallet} />;
      
      case 'lobby':
        return (
          <div className="max-w-4xl mx-auto p-6">
            <div className="text-center mb-8">
              <h1 className="text-4xl font-bold text-white mb-4">Connect-Four Arena</h1>
              <p className="text-xl text-white/80">Stake GT tokens and play for rewards!</p>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-6">
                <TokenBalances balances={balances} />
                <BuyTokens 
                  signer={signer} 
                  contractAddresses={CONTRACT_ADDRESSES}
                  onPurchase={() => loadBalances(account)}
                />
              </div>
              
              <div className="space-y-6">
                <Matchmaking 
                  account={account}
                  socket={socket}
                  balances={balances}
                  onMatchFound={handleMatchFound}
                />
              </div>
            </div>
            
            <div className="mt-8 text-center">
              <button 
                onClick={() => setGameState('history')}
                className="btn-secondary"
              >
                View Transaction History
              </button>
            </div>
          </div>
        );
      
      case 'game':
        return (
          <ConnectFourGame 
            match={currentMatch}
            account={account}
            socket={socket}
            onGameEnd={handleGameEnd}
            contractAddresses={CONTRACT_ADDRESSES}
            signer={signer}
          />
        );
      
      case 'history':
        return (
          <div className="max-w-4xl mx-auto p-6">
            <div className="text-center mb-8">
              <h1 className="text-4xl font-bold text-white mb-4">Transaction History</h1>
              <button 
                onClick={() => setGameState('lobby')}
                className="btn-primary"
              >
                Back to Lobby
              </button>
            </div>
            
            <TransactionHistory transactions={transactions} />
          </div>
        );
      
      default:
        return <WalletConnect onConnect={connectWallet} />;
    }
  };

  return (
    <div className="App min-h-screen">
      {renderContent()}
    </div>
  );
}

export default App;
