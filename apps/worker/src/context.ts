import { readFileSync } from "node:fs";
import { createDb } from "@antproof/db";
import { createChainClient, type ChainId } from "@antproof/engine";
import { deploymentSchema } from "@antproof/protocol";
import type { PublicClient } from "viem";
import { env } from "./env.ts";

export const db = createDb(env.DATABASE_URL, 8);
export const deployment = deploymentSchema.parse(JSON.parse(readFileSync(env.DEPLOYMENT_FILE, "utf8")));
if (deployment.chainId !== env.APP_CHAIN_ID) throw new Error(`Deployment file is for chain ${deployment.chainId}, APP_CHAIN_ID is ${env.APP_CHAIN_ID}`);

export const appClient: PublicClient = createChainClient(env.APP_CHAIN_ID, env.RPC_URL);
export const targetClients: Record<ChainId, PublicClient> = {
  46630: createChainClient(46630, env.TARGET_RPC_URL_46630),
  4663: createChainClient(4663, env.TARGET_RPC_URL_4663),
};

export function log(scope: string, message: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ at: new Date().toISOString(), scope, message, ...extra }));
}

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error)).split("\n")[0]!.slice(0, 300);
