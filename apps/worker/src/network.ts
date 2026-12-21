import type { ChainId } from "@antproof/engine";
import { db, log, targetClients } from "./context.ts";

const SPAN = 20n;
const BACKFILL_POINTS = 48;
const KEEP_DAYS = 14;

async function sample(chainId: ChainId, blockNumber: bigint): Promise<void> {
  const blocks = await Promise.all(Array.from({ length: Number(SPAN) }, (_, i) => targetClients[chainId].getBlock({ blockNumber: blockNumber - BigInt(i) })));
  const data = {
    timestamp: new Date(Number(blocks[0]!.timestamp) * 1000),
    txCount: blocks.reduce((sum, b) => sum + b.transactions.length, 0),
    gasUsed: blocks.reduce((sum, b) => sum + b.gasUsed, 0n),
    baseFeeWei: blocks[0]!.baseFeePerGas ?? 0n,
  };
  await db.networkSample.upsert({ where: { chainId_blockNumber: { chainId, blockNumber } }, create: { chainId, blockNumber, ...data }, update: data });
}

export async function sampleNetworks(): Promise<void> {
  await Promise.all(([46630, 4663] as const).map(async (chainId) => sample(chainId, await targetClients[chainId].getBlockNumber())));
  await db.networkSample.deleteMany({ where: { timestamp: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } } });
}

export async function backfillNetworks(): Promise<void> {
  for (const chainId of [46630, 4663] as const) {
    if ((await db.networkSample.count({ where: { chainId, timestamp: { gt: new Date(Date.now() - 86_400_000) } } })) >= BACKFILL_POINTS) continue;
    const client = targetClients[chainId];
    const head = await client.getBlock();
    const past = await client.getBlock({ blockNumber: head.number - 500_000n });
    const perDay = (500_000n * 86_400n) / (head.timestamp - past.timestamp);
    for (let i = 1; i <= BACKFILL_POINTS; i++) await sample(chainId, head.number - (perDay * BigInt(i)) / BigInt(BACKFILL_POINTS));
    log("network", "backfilled", { chainId });
  }
}
