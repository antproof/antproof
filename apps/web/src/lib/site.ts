import "server-only";
import { chains } from "@antproof/engine/client";
import { env } from "./env";
import { getServer } from "./server";

export type SiteConfig = { chainId: 46630 | 4663; chainLabel: "Testnet" | "Mainnet"; networks: Record<"Testnet" | "Mainnet", string | null>; explorer: string; recorder: `0x${string}`; publicUrl: string; token: string | null };

export function siteConfig(): SiteConfig {
  const { deployment } = getServer();
  const chainId = deployment.chainId as 46630 | 4663;
  const { PUBLIC_URL, TESTNET_URL, MAINNET_URL } = env();
  // Each network is its own site. The other one stays null until its URL is set.
  const networks = chainId === 4663 ? { Testnet: TESTNET_URL ?? null, Mainnet: PUBLIC_URL } : { Testnet: PUBLIC_URL, Mainnet: MAINNET_URL ?? null };
  return { chainId, chainLabel: chainId === 4663 ? "Mainnet" : "Testnet", networks, explorer: chains[chainId].blockExplorers.default.url, recorder: deployment.contracts.recorder.address, publicUrl: env().PUBLIC_URL, token: env().TOKEN_ADDRESS ?? null };
}
