# Base Survivor - Elimination Game on Base

An elimination-style on-chain game built on Base where players compete in timed survival rounds based on ETH price movements.

## Game Mechanics

- **Entry Fee**: 0.00007 ETH (~$0.20)
- **Tick Duration**: 2 minutes
- **Elimination Threshold**: ±0.2% price movement
- **Asset**: ETH (using Chainlink ETH/USD price feed)
- **Winner**: Last survivor(s) win the prize pool (minus 5% owner fee)

### How It Works

1. Players join a round by choosing UP or DOWN
2. Every 2 minutes, the contract checks ETH price:
   - Price up >0.2% → DOWN players eliminated
   - Price down >0.2% → UP players eliminated  
   - Within ±0.2% → No eliminations
3. Last survivor wins, or survivors split after max ticks (50)
4. Single player gets full refund

## Tech Stack

- **Frontend**: React + Vite
- **Wallet**: Wagmi with Farcaster Frame SDK (Base miniapp compatible)
- **Smart Contract**: Solidity 0.8.24
- **Price Oracle**: Chainlink ETH/USD
- **Network**: Base Sepolia (testnet) / Base (mainnet)

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Configuration

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

Edit `.env`:
```
PRIVATE_KEY=your_private_key_here
BASE_SEPOLIA_RPC_URL=https://sepolia.base.org
BASESCAN_API_KEY=your_basescan_api_key
VITE_CONTRACT_ADDRESS=deployed_contract_address
```

⚠️ **SECURITY**: Never use your main wallet's private key. Use a dedicated deployment wallet.

### 3. Compile Smart Contract

```bash
npm run compile
```

### 4. Deploy Contract

Deploy to Base Sepolia testnet:

```bash
npm run deploy
```

After deployment, copy the contract address to `.env` as `VITE_CONTRACT_ADDRESS`.

### 5. Run Frontend

```bash
npm run dev
```

Visit `http://localhost:3000`

## Smart Contract Functions

### Owner Functions
- `createRound()` - Create new round
- `startRound()` - Start round after players join
- `resolveTick()` - Resolve tick and eliminate players
- `updatePriceFeed(address)` - Update Chainlink feed
- `emergencyWithdraw()` - Emergency withdrawal

### Player Functions
- `joinRound(uint8 choice)` - Join with UP (0) or DOWN (1)

### View Functions
- `getCurrentRound()` - Get current round info
- `getRoundPlayers(uint256)` - Get players list
- `getSurvivors(uint256)` - Get alive players
- `getPriceHistory(uint256)` - Get price history
- `getRoundHistory(uint256)` - Get completed round data
- `getLatestPrice()` - Get current ETH price

## Base Miniapp Configuration

The project includes:
- `farcaster.json` - Miniapp manifest
- Frame metadata in `index.html`
- Wagmi with injected connector for Farcaster wallet
- Proper embed dimensions (432x620)

## Chainlink Price Feeds

- **Base Sepolia**: `0x4aDC67696bA383F43DD60A9e78F2C97Fbbfc7cb1`
- **Base Mainnet**: `0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70`

## Project Structure

```
base-survivor-miniapp/
├── contracts/
│   └── BaseSurvivor.sol       # Main game contract
├── scripts/
│   ├── deploy.js              # Deployment script
│   └── createRound.js         # Create round helper
├── src/
│   ├── App.jsx                # Main React component
│   ├── App.css                # Styling
│   ├── main.jsx               # React entry point
│   ├── wagmi.js               # Wagmi configuration
│   └── contract.js            # Contract ABI & config
├── farcaster.json             # Farcaster miniapp config
├── hardhat.config.js          # Hardhat configuration
├── vite.config.js             # Vite configuration
└── package.json
```

## Owner Operations

### Create a Round

```bash
npx hardhat run scripts/createRound.js --network base-sepolia
```

### Manual Contract Interaction

```javascript
const contract = await ethers.getContractAt("BaseSurvivor", CONTRACT_ADDRESS);

// Start round
await contract.startRound();

// Resolve tick (call every 2 minutes while round active)
await contract.resolveTick();
```

## Development

### Local Testing

```bash
# Run tests
npx hardhat test

# Local node
npx hardhat node

# Deploy locally
npx hardhat run scripts/deploy.js --network localhost
```

## Security Features

- Safe withdrawal pattern for payouts
- Owner-only administrative functions
- Emergency withdrawal when no active rounds
- Reentrancy protection via Solidity 0.8+
- Chainlink oracle for reliable price data

## License

MIT
