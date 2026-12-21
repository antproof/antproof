import "server-only";
import { readFileSync } from "node:fs";
import { createDb, type PrismaClient } from "@antproof/db";
import { createChainClient, type ChainId } from "@antproof/engine/client";
import { deploymentSchema, type Deployment } from "@antproof/protocol";
import type { PublicClient } from "viem";
import { env } from "./env";

type Server = { db: PrismaClient; deployment: Deployment; client: PublicClient; targets: Record<ChainId, PublicClient> };
const store = globalThis as unknown as { __antproof?: Server };

export function getServer(): Server {
  if (store.__antproof) return store.__antproof;
  const { DATABASE_URL, DEPLOYMENT_FILE, APP_CHAIN_ID, RPC_URL } = env();
  const deployment = deploymentSchema.parse(JSON.parse(readFileSync(/* turbopackIgnore: true */ DEPLOYMENT_FILE, "utf8")));
  if (deployment.chainId !== APP_CHAIN_ID) throw new Error("Deployment file and APP_CHAIN_ID point to different chains");
  const client = createChainClient(APP_CHAIN_ID, RPC_URL);
  const other: ChainId = APP_CHAIN_ID === 46630 ? 4663 : 46630;
  store.__antproof = { db: createDb(DATABASE_URL, 10), deployment, client, targets: { [APP_CHAIN_ID]: client, [other]: createChainClient(other) } as Record<ChainId, PublicClient> };
  return store.__antproof;
}
