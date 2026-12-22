import { createPublicClient, defineChain, http, type PublicClient } from "viem";

const nativeCurrency = { name: "Ether", symbol: "ETH", decimals: 18 };

export const robinhoodTestnet = defineChain({
  id: 46630,
  name: "Robinhood Chain Testnet",
  nativeCurrency,
  rpcUrls: { default: { http: ["https://rpc.testnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://explorer.testnet.chain.robinhood.com", apiUrl: "https://explorer.testnet.chain.robinhood.com/api" } },
  testnet: true,
});

export const robinhoodMainnet = defineChain({
  id: 4663,
  name: "Robinhood Chain",
  nativeCurrency,
  rpcUrls: { default: { http: ["https://rpc.mainnet.chain.robinhood.com"] } },
  blockExplorers: { default: { name: "Blockscout", url: "https://robinhoodchain.blockscout.com", apiUrl: "https://robinhoodchain.blockscout.com/api" } },
});

export const chains = { 46630: robinhoodTestnet, 4663: robinhoodMainnet } as const;
export type ChainId = keyof typeof chains;
export const isChainId = (id: number): id is ChainId => id in chains;

export function createChainClient(chainId: ChainId, rpcUrl?: string): PublicClient {
  // No batching: the public nodes answer a whole batch with HTTP 429 under load, failing every call in it. Single calls are retried for ~30 s.
  return createPublicClient({ chain: chains[chainId], transport: http(rpcUrl, { retryCount: 6, retryDelay: 500, timeout: 15_000 }) });
}
