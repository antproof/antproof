import "server-only";
import { chains } from "@antproof/engine/client";
import { env } from "./env";
import { getServer } from "./server";

export type SiteConfig = { chainId: 46630 | 4663; chainLabel: string; explorer: string; recorder: `0x${string}`; publicUrl: string; token: string | null };

export function siteConfig(): SiteConfig {
  const { deployment } = getServer();
  const chainId = deployment.chainId as 46630 | 4663;
  return { chainId, chainLabel: chainId === 4663 ? "Mainnet" : "Testnet", explorer: chains[chainId].blockExplorers.default.url, recorder: deployment.contracts.recorder.address, publicUrl: env().PUBLIC_URL, token: env().TOKEN_ADDRESS ?? null };
}
