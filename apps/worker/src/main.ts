import { runNextAnalysis } from "./analysis.ts";
import { db, errorText, log } from "./context.ts";
import { env } from "./env.ts";
import { assertPublishedSkills, indexProtocol } from "./indexer.ts";
import { backfillNetworks, sampleNetworks } from "./network.ts";
import { reviewListings, reviewReports, runSourceImports } from "./reviews.ts";
import { seedAnalyses } from "./seed.ts";
import { deliverWebhooks, scheduleWatches } from "./watches.ts";

let stopping = false;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function loop(name: string, everyMs: number, task: () => Promise<unknown>): Promise<void> {
  while (!stopping) {
    let busy: unknown = false;
    try {
      busy = await task();
    } catch (error) {
      log(name, "error", { error: errorText(error) });
    }
    if (busy !== true) await sleep(everyMs);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stopping = true;
    log("worker", "stopping");
    void db.$disconnect().finally(() => process.exit(0));
  });
}

await assertPublishedSkills();
await seedAnalyses();
log("worker", "started", { chainId: env.APP_CHAIN_ID });
void backfillNetworks().catch((error: unknown) => log("network", "backfill error", { error: errorText(error) }));

await Promise.all([
  ...Array.from({ length: env.ANALYSIS_CONCURRENCY }, () => loop("analysis", 1000, runNextAnalysis)),
  loop("indexer", 4000, indexProtocol),
  loop("watches", 15_000, scheduleWatches),
  loop("webhooks", 10_000, deliverWebhooks),
  loop("reports", 5000, reviewReports),
  loop("listings", 5000, reviewListings),
  loop("imports", 5000, runSourceImports),
  loop("network", 60_000, sampleNetworks),
]);
