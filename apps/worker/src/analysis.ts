import { Prisma } from "@antproof/db";
import { analyze, countVerdicts, diffResults, findSkill, isChainId, NotAContractError, resultDigest, type AnalysisResult } from "@antproof/engine";
import type { Address } from "viem";
import { db, errorText, log, targetClients } from "./context.ts";
import { queueWatchEvents } from "./watches.ts";

const STALE_MINUTES = 5;
const MAX_ATTEMPTS = 3;

async function claim(): Promise<string | null> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "Analysis" SET status = 'RUNNING', "startedAt" = now(), attempts = attempts + 1, step = 'inspect'
    WHERE id = (
      SELECT id FROM "Analysis"
      WHERE status = 'QUEUED' OR (status = 'RUNNING' AND "startedAt" < now() - make_interval(mins => ${STALE_MINUTES}) AND attempts < ${MAX_ATTEMPTS})
      ORDER BY (origin IN ('WATCH', 'SEED')), "createdAt" LIMIT 1 FOR UPDATE SKIP LOCKED
    ) RETURNING id`;
  return rows[0]?.id ?? null;
}

export async function runNextAnalysis(): Promise<boolean> {
  const id = await claim();
  if (!id) return false;
  const job = await db.analysis.findUniqueOrThrow({ where: { id } });
  const skill = findSkill(job.skillId);
  try {
    if (!skill || !isChainId(job.chainId)) throw new Error("Unknown skill or network");
    const result = await analyze({
      chainId: job.chainId,
      address: job.address as Address,
      skill,
      client: targetClients[job.chainId],
      onStep: (step) => void db.analysis.update({ where: { id }, data: { step } }).catch(() => {}),
    });
    await store(id, result);
    log("analysis", "done", { id, address: job.address, source: result.source.status });
  } catch (error) {
    const final = error instanceof NotAContractError || job.attempts >= MAX_ATTEMPTS || !skill;
    await db.analysis.update({ where: { id }, data: final ? { status: "FAILED", step: "failed", error: errorText(error), finishedAt: new Date() } : { status: "QUEUED", step: "retrying", error: errorText(error) } });
    log("analysis", final ? "failed" : "retry", { id, error: errorText(error) });
  }
  return true;
}

async function store(id: string, result: AnalysisResult): Promise<void> {
  const counts = countVerdicts(result);
  const previous = await db.analysis.findFirst({
    where: { chainId: result.chainId, address: result.target, skillId: result.skill.id, status: "DONE", id: { not: id } },
    orderBy: { blockNumber: "desc" },
  });
  const changes = previous?.result ? diffResults(previous.result as unknown as AnalysisResult, result) : [];
  await db.$transaction([
    db.analysis.update({
      where: { id },
      data: {
        status: "DONE",
        step: "done",
        error: null,
        finishedAt: new Date(),
        address: result.target,
        skillVersion: result.skill.version,
        blockNumber: BigInt(result.block.number),
        blockTime: new Date(result.block.timestamp * 1000),
        result: result as unknown as Prisma.InputJsonValue,
        digest: resultDigest(result),
        name: result.inspection.token?.name ?? result.inspection.nft?.name ?? (result.source.implementation ?? result.source.target).contractName,
        symbol: result.inspection.token?.symbol ?? result.inspection.nft?.symbol ?? null,
        proxyKind: result.inspection.proxy.kind,
        sourceStatus: result.source.status,
        passCount: counts.PASS,
        failCount: counts.FAIL,
        unknownCount: counts.UNKNOWN,
        naCount: counts.NOT_APPLICABLE,
        errorCount: counts.ERROR,
        previousId: previous?.id ?? null,
      },
    }),
    db.change.createMany({ data: changes.map((change) => ({ analysisId: id, chainId: result.chainId, address: result.target, ...change })) }),
  ]);
  await queueWatchEvents(id, result, changes);
}
