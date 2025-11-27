import hre from "hardhat";

async function main() {
  const contractAddress = process.env.VITE_CONTRACT_ADDRESS;
  
  if (!contractAddress) {
    console.error("Please set VITE_CONTRACT_ADDRESS in .env");
    process.exit(1);
  }
  
  console.log("Interacting with BaseSurvivor at:", contractAddress);
  
  const BaseSurvivor = await hre.ethers.getContractFactory("BaseSurvivor");
  const contract = BaseSurvivor.attach(contractAddress);
  
  // Create a new round
  console.log("\nCreating new round...");
  const tx = await contract.createRound();
  await tx.wait();
  console.log("Round created successfully!");
  console.log("Transaction hash:", tx.hash);
  
  // Get current round info
  try {
    const currentRoundId = await contract.currentRoundId();
    console.log("\nCurrent Round ID:", currentRoundId.toString());
    
    const roundInfo = await contract.rounds(currentRoundId);
    console.log("Round Status:", roundInfo.status);
    console.log("Total Players:", roundInfo.totalPlayers.toString());
    console.log("Prize Pool:", roundInfo.prizePool.toString());
  } catch (error) {
    console.log("\nCould not fetch round details:", error.message);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
