import hre from "hardhat";

async function main() {
  const network = hre.network.name;
  console.log(`Deploying BaseSurvivor contract to ${network}...`);
  
  // Chainlink ETH/USD Price Feed addresses
  // Base Mainnet: 0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70
  // Base Sepolia: 0x4aDC67696bA383F43DD60A9e78F2C97Fbbfc7cb1
  const PRICE_FEED_ADDRESS = network === 'base' 
    ? "0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70"  // Base Mainnet
    : "0x4aDC67696bA383F43DD60A9e78F2C97Fbbfc7cb1"; // Base Sepolia
  
  const BaseSurvivor = await hre.ethers.getContractFactory("BaseSurvivor");
  const baseSurvivor = await BaseSurvivor.deploy(PRICE_FEED_ADDRESS);
  
  await baseSurvivor.waitForDeployment();
  
  const contractAddress = await baseSurvivor.getAddress();
  
  console.log("BaseSurvivor deployed to:", contractAddress);
  console.log("\nAdd this to your .env file:");
  console.log(`VITE_CONTRACT_ADDRESS=${contractAddress}`);
  
  console.log("\nWaiting for block confirmations...");
  await baseSurvivor.deploymentTransaction().wait(6);
  
  console.log("\nVerifying contract on Basescan...");
  try {
    await hre.run("verify:verify", {
      address: contractAddress,
      constructorArguments: [PRICE_FEED_ADDRESS],
    });
    console.log("Contract verified successfully!");
  } catch (error) {
    console.log("Verification failed:", error.message);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
