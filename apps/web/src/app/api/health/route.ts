import { json } from "@/lib/http";
import { getServer } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const { db, client, deployment } = getServer();
  const started = Date.now();
  const [database, rpc, queue] = await Promise.allSettled([db.$queryRaw`SELECT 1`, client.getChainId(), db.analysis.count({ where: { status: "QUEUED", createdAt: { lt: new Date(Date.now() - 300_000) } } })]);
  const checks = { database: database.status === "fulfilled", rpc: rpc.status === "fulfilled" && rpc.value === deployment.chainId, worker: queue.status === "fulfilled" && queue.value === 0 };
  return json({ ok: Object.values(checks).every(Boolean), checks, chainId: deployment.chainId, tookMs: Date.now() - started }, { status: checks.database && checks.rpc ? 200 : 503 });
}
