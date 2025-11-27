import { useState, useEffect } from 'react'
import { useAccount, useConnect, useDisconnect, useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { parseEther, formatEther } from 'viem'
import { CONTRACT_ADDRESS, CONTRACT_ABI, ROUND_STATUS, CHOICE } from './contract'
import sdk from '@farcaster/frame-sdk'
import './App.css'

function App() {
  const [isSDKLoaded, setIsSDKLoaded] = useState(false)
  const [selectedChoice, setSelectedChoice] = useState(null)
  const [notification, setNotification] = useState('')
  
  const { address, isConnected } = useAccount()
  const { connect, connectors } = useConnect()
  const { disconnect } = useDisconnect()
  const { writeContract, data: hash, isPending } = useWriteContract()
  
  // Load Farcaster SDK
  useEffect(() => {
    const load = async () => {
      try {
        await sdk.actions.ready()
        setIsSDKLoaded(true)
      } catch (error) {
        console.error('Failed to load Farcaster SDK:', error)
      }
    }
    load()
  }, [])
  
  // Read contract data
  const { data: currentRound, refetch: refetchRound } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getCurrentRound',
  })
  
  const { data: roundPlayers, refetch: refetchPlayers } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getRoundPlayers',
    args: currentRound?.id ? [currentRound.id] : undefined,
  })
  
  const { data: hasJoined } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'hasPlayerJoined',
    args: currentRound?.id && address ? [currentRound.id, address] : undefined,
  })
  
  const { data: latestPrice } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getLatestPrice',
  })
  
  // Transaction confirmation
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash,
  })
  
  useEffect(() => {
    if (isConfirmed) {
      showNotification('Transaction confirmed!')
      refetchRound()
      refetchPlayers()
    }
  }, [isConfirmed, refetchRound, refetchPlayers])
  
  // Auto-refresh every 10 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      refetchRound()
      refetchPlayers()
    }, 10000)
    return () => clearInterval(interval)
  }, [refetchRound, refetchPlayers])
  
  const showNotification = (message) => {
    setNotification(message)
    setTimeout(() => setNotification(''), 5000)
  }
  
  const handleConnect = () => {
    if (connectors[0]) {
      connect({ connector: connectors[0] })
    }
  }
  
  const handleJoinRound = async (choice) => {
    if (!isConnected) {
      showNotification('Please connect wallet first')
      return
    }
    
    try {
      await writeContract({
        address: CONTRACT_ADDRESS,
        abi: CONTRACT_ABI,
        functionName: 'joinRound',
        args: [choice],
        value: parseEther('0.00007'),
      })
    } catch (error) {
      console.error('Join error:', error)
      showNotification('Failed to join round')
    }
  }
  
  const formatPrice = (price) => {
    if (!price) return '---'
    return `$${(Number(price) / 1e8).toFixed(2)}`
  }
  
  const formatAddress = (addr) => {
    if (!addr) return ''
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`
  }
  
  const getTimeUntilNextTick = () => {
    if (!currentRound || currentRound.status !== 1) return null
    const lastTick = Number(currentRound.lastTickTime)
    const nextTick = lastTick + 120 // 2 minutes
    const now = Math.floor(Date.now() / 1000)
    const remaining = nextTick - now
    if (remaining <= 0) return 'Processing...'
    const minutes = Math.floor(remaining / 60)
    const seconds = remaining % 60
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }
  
  const roundStatus = currentRound ? ROUND_STATUS[currentRound.status] : 'LOADING'
  const upPlayers = roundPlayers?.filter(p => p.choice === 0 && p.isAlive).length || 0
  const downPlayers = roundPlayers?.filter(p => p.choice === 1 && p.isAlive).length || 0
  
  return (
    <div className="app">
      <header className="header">
        <h1>⚡ BASE SURVIVOR</h1>
        <p className="tagline">Eliminate or be eliminated</p>
      </header>
      
      {notification && (
        <div className="notification">{notification}</div>
      )}
      
      <div className="container">
        {/* Wallet Connection */}
        <div className="card wallet-card">
          {isConnected ? (
            <div className="wallet-info">
              <span className="wallet-address">{formatAddress(address)}</span>
              <button onClick={() => disconnect()} className="btn btn-secondary">
                Disconnect
              </button>
            </div>
          ) : (
            <button onClick={handleConnect} className="btn btn-primary btn-large">
              Connect Wallet
            </button>
          )}
        </div>
        
        {/* Current Price */}
        <div className="card price-card">
          <div className="price-label">ETH PRICE</div>
          <div className="price-value">{formatPrice(latestPrice)}</div>
        </div>
        
        {/* Round Info */}
        {currentRound && (
          <div className="card round-card">
            <div className="round-header">
              <h2>Round #{currentRound.id?.toString()}</h2>
              <span className={`status-badge status-${roundStatus.toLowerCase()}`}>
                {roundStatus}
              </span>
            </div>
            
            <div className="round-stats">
              <div className="stat">
                <span className="stat-label">Prize Pool</span>
                <span className="stat-value">{formatEther(currentRound.prizePool || 0n)} ETH</span>
              </div>
              <div className="stat">
                <span className="stat-label">Players Alive</span>
                <span className="stat-value">{currentRound.alivePlayers?.toString() || 0}</span>
              </div>
              <div className="stat">
                <span className="stat-label">Current Tick</span>
                <span className="stat-value">{currentRound.currentTick?.toString() || 0}/50</span>
              </div>
              {roundStatus === 'ACTIVE' && (
                <div className="stat">
                  <span className="stat-label">Next Tick</span>
                  <span className="stat-value countdown">{getTimeUntilNextTick()}</span>
                </div>
              )}
            </div>
            
            {/* Last Price (if active) */}
            {roundStatus === 'ACTIVE' && currentRound.lastPrice && (
              <div className="last-price">
                <span>Last Tick Price:</span>
                <strong>{formatPrice(currentRound.lastPrice)}</strong>
              </div>
            )}
          </div>
        )}
        
        {/* Join Round */}
        {roundStatus === 'PENDING' && !hasJoined && (
          <div className="card join-card">
            <h2>Choose Your Position</h2>
            <p className="join-description">
              Entry Fee: 0.00007 ETH (~$0.20)
            </p>
            <p className="join-description">
              Elimination Threshold: ±0.2% price movement
            </p>
            <p className="join-description">
              Tick Duration: 2 minutes
            </p>
            
            <div className="choice-buttons">
              <button
                className={`btn btn-up ${selectedChoice === CHOICE.UP ? 'selected' : ''}`}
                onClick={() => setSelectedChoice(CHOICE.UP)}
                disabled={isPending || isConfirming}
              >
                📈 UP
              </button>
              <button
                className={`btn btn-down ${selectedChoice === CHOICE.DOWN ? 'selected' : ''}`}
                onClick={() => setSelectedChoice(CHOICE.DOWN)}
                disabled={isPending || isConfirming}
              >
                📉 DOWN
              </button>
            </div>
            
            {selectedChoice !== null && (
              <button
                className="btn btn-primary btn-large"
                onClick={() => handleJoinRound(selectedChoice)}
                disabled={isPending || isConfirming}
              >
                {isPending || isConfirming ? 'Joining...' : 'Join Round'}
              </button>
            )}
          </div>
        )}
        
        {/* Already Joined */}
        {hasJoined && (
          <div className="card joined-card">
            <h3>✅ You're in the game!</h3>
            <p>Wait for the round to start and may the odds be in your favor.</p>
          </div>
        )}
        
        {/* Player Distribution */}
        {roundPlayers && roundPlayers.length > 0 && (
          <div className="card players-card">
            <h3>Player Distribution</h3>
            <div className="player-distribution">
              <div className="distribution-bar">
                <div 
                  className="bar-up" 
                  style={{ width: `${(upPlayers / (upPlayers + downPlayers) * 100) || 0}%` }}
                >
                  <span>{upPlayers} UP</span>
                </div>
                <div 
                  className="bar-down"
                  style={{ width: `${(downPlayers / (upPlayers + downPlayers) * 100) || 0}%` }}
                >
                  <span>{downPlayers} DOWN</span>
                </div>
              </div>
            </div>
            
            <div className="players-list">
              {roundPlayers.slice(0, 10).map((player, idx) => (
                <div key={idx} className={`player-item ${!player.isAlive ? 'eliminated' : ''}`}>
                  <span className="player-address">{formatAddress(player.addr)}</span>
                  <span className={`player-choice choice-${player.choice === 0 ? 'up' : 'down'}`}>
                    {player.choice === 0 ? '📈 UP' : '📉 DOWN'}
                  </span>
                  {!player.isAlive && <span className="eliminated-badge">💀</span>}
                </div>
              ))}
              {roundPlayers.length > 10 && (
                <div className="players-more">
                  +{roundPlayers.length - 10} more players
                </div>
              )}
            </div>
          </div>
        )}
        
        {/* Instructions */}
        <div className="card info-card">
          <h3>How to Play</h3>
          <ol>
            <li>Connect your wallet to Base network</li>
            <li>Choose UP or DOWN based on your ETH price prediction</li>
            <li>Pay 0.00007 ETH entry fee to join</li>
            <li>Every 2 minutes, price is checked:
              <ul>
                <li>If price moves up &gt;0.2%: DOWN players eliminated</li>
                <li>If price moves down &gt;0.2%: UP players eliminated</li>
                <li>If within ±0.2%: No eliminations</li>
              </ul>
            </li>
            <li>Last survivor(s) win the prize pool!</li>
          </ol>
        </div>
      </div>
      
      <footer className="footer">
        <p>Built on Base • Powered by Chainlink</p>
      </footer>
    </div>
  )
}

export default App
