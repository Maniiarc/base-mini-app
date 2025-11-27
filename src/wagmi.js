import { http, createConfig } from 'wagmi'
import { base, baseSepolia } from 'wagmi/chains'
import { injected } from 'wagmi/connectors'
import sdk from '@farcaster/frame-sdk'

export const config = createConfig({
  chains: [base, baseSepolia],
  connectors: [
    injected({
      target() {
        return {
          id: 'farcaster',
          name: 'Farcaster Wallet',
          provider: typeof window !== 'undefined' ? window.ethereum : undefined,
        }
      },
    }),
  ],
  transports: {
    [base.id]: http(),
    [baseSepolia.id]: http(),
  },
})
