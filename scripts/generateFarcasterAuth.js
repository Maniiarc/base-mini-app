/**
 * Generate Farcaster Account Association
 * 
 * This script helps you generate the account association for farcaster.json
 * 
 * Steps:
 * 1. You need your Farcaster FID (Farcaster ID)
 * 2. You need to sign a message with your custody address
 * 
 * Run: node scripts/generateFarcasterAuth.js
 */

import { createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { mainnet } from 'viem/chains';

const DOMAIN = 'base-survivor-miniapp.vercel.app';

async function generateAccountAssociation() {
  console.log('\n🔐 Farcaster Account Association Generator\n');
  
  // You need to provide these values
  const FID = process.env.FARCASTER_FID; // Your Farcaster ID
  const CUSTODY_ADDRESS = process.env.FARCASTER_CUSTODY_ADDRESS; // Your Farcaster custody address
  const PRIVATE_KEY = process.env.PRIVATE_KEY; // Private key of custody address
  
  if (!FID || !CUSTODY_ADDRESS || !PRIVATE_KEY) {
    console.error('❌ Missing environment variables!');
    console.log('\nPlease set in your .env file:');
    console.log('FARCASTER_FID=your_farcaster_id');
    console.log('FARCASTER_CUSTODY_ADDRESS=0x...');
    console.log('PRIVATE_KEY=0x... (custody address private key)');
    console.log('\nTo find your FID:');
    console.log('1. Go to https://warpcast.com/~/settings');
    console.log('2. Look for "Advanced" section');
    console.log('3. Your FID is listed there');
    return;
  }

  try {
    // Create header
    const header = {
      fid: parseInt(FID),
      type: 'custody',
      key: CUSTODY_ADDRESS
    };
    
    const headerBase64 = Buffer.from(JSON.stringify(header)).toString('base64');
    
    // Create payload
    const payload = {
      domain: DOMAIN
    };
    
    const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString('base64');
    
    // Create message to sign
    const message = `${headerBase64}.${payloadBase64}`;
    
    // Sign the message
    const account = privateKeyToAccount(PRIVATE_KEY);
    const client = createWalletClient({
      account,
      chain: mainnet,
      transport: http()
    });
    
    const signature = await client.signMessage({
      account,
      message: message
    });
    
    // Output the result
    console.log('✅ Account Association Generated!\n');
    console.log('Copy this into your farcaster.json:\n');
    console.log(JSON.stringify({
      accountAssociation: {
        header: headerBase64,
        payload: payloadBase64,
        signature: signature
      }
    }, null, 2));
    
    console.log('\n📝 Full farcaster.json:');
    console.log(JSON.stringify({
      accountAssociation: {
        header: headerBase64,
        payload: payloadBase64,
        signature: signature
      },
      frame: {
        version: '1',
        name: 'Base Survivor',
        iconUrl: `https://${DOMAIN}/icon.png`,
        splashImageUrl: `https://${DOMAIN}/splash.png`,
        splashBackgroundColor: '#0052FF',
        homeUrl: `https://${DOMAIN}`,
        webhookUrl: `https://${DOMAIN}/webhook`
      }
    }, null, 2));
    
  } catch (error) {
    console.error('❌ Error generating signature:', error.message);
  }
}

generateAccountAssociation();
