import { createHash } from "node:crypto";
import type { Prisma } from "@antproof/db";
import { fetchSource, findSkill, inspectContract, isChainId, viewAt, type AnalysisResult } from "@antproof/engine";
import type { Address } from "viem";
import { z } from "zod";
import { db, errorText, log, targetClients } from "./context.ts";

type Finished = { status: string; result: unknown; error: string | null };
const verdictMap = (result: AnalysisResult) => new Map(result.rules.map((r) => [r.id, r.verdict]));

async function analysisFor(row: { analysisId: string | null }, target: { chainId: number; address: string; skillId: string }): Promise<{ id: string; job: Finished | null }> {
  if (row.analysisId) return { id: row.analysisId, job: await db.analysis.findUnique({ where: { id: row.analysisId } }) };
  const { id } = await db.analysis.create({ data: { ...target, skillVersion: findSkill(target.skillId)?.version ?? "unknown", origin: "API" } });
  return { id, job: null };
}

export async function reviewReports(): Promise<void> {
  for (const report of await db.communityReport.findMany({ where: { status: "PENDING" }, take: 10 })) {
    const claimed = report.result as unknown as AnalysisResult;
    const { id, job } = await analysisFor(report, { chainId: claimed.chainId, address: claimed.target, skillId: claimed.skill.id });
    if (!report.analysisId) await db.communityReport.update({ where: { proofId: report.proofId }, data: { analysisId: id } });
    if (!job || !["DONE", "FAILED"].includes(job.status)) continue;
    if (job.status === "FAILED") {
      await db.communityReport.update({ where: { proofId: report.proofId }, data: { status: "FAILED", detail: job.error } });
      continue;
    }
    const ours = verdictMap(job.result as AnalysisResult);
    const differing = [...verdictMap(claimed)].filter(([rule, verdict]) => ours.get(rule) !== verdict).map(([rule]) => rule);
    await db.communityReport.update({ where: { proofId: report.proofId }, data: { status: differing.length ? "DIFFERS" : "AGREES", detail: differing.length ? `Different verdict for ${differing.join(", ")}` : "Every verdict matches an independent run" } });
  }
}

export async function reviewListings(): Promise<void> {
  for (const listing of await db.listing.findMany({ where: { status: "PENDING" }, take: 10 })) {
    const { id, job } = await analysisFor(listing, { chainId: listing.chainId, address: listing.address, skillId: "control-surface" });
    if (!listing.analysisId) await db.listing.update({ where: { id: listing.id }, data: { analysisId: id } });
    if (!job || !["DONE", "FAILED"].includes(job.status)) continue;
    const source = job.status === "DONE" ? (job.result as AnalysisResult).source.status : null;
    const listed = source === "EXACT_MATCH" || source === "VERIFIED_UPGRADEABLE";
    await db.listing.update({ where: { id: listing.id }, data: { status: listed ? "LISTED" : "REJECTED", reason: listed ? null : (job.error ?? `Source status is ${source}. A listing needs source that recompiles to the deployed code.`) } });
  }
}

const treeSchema = z.object({ truncated: z.boolean(), tree: z.array(z.object({ path: z.string(), type: z.string(), sha: z.string() })) });
const isDependency = (path: string) => /(^|\/)(node_modules|lib|dependencies)\/|^@|^npm\//.test(path);
export const gitBlobSha = (content: string): string => createHash("sha1").update(`blob ${Buffer.byteLength(content)}\0`).update(content).digest("hex");

export async function runSourceImports(): Promise<void> {
  const job = await db.sourceImport.findFirst({ where: { status: "QUEUED" }, orderBy: { createdAt: "asc" } });
  if (!job) return;
  try {
    if (!isChainId(job.chainId)) throw new Error("Unknown network");
    const client = targetClients[job.chainId];
    const view = viewAt(client, await client.getBlockNumber());
    const { inspection } = await inspectContract(view, job.address as Address);
    const bundle = await fetchSource(job.chainId, inspection.proxy.implementation ?? (job.address as Address));
    if (!bundle?.input) throw new Error("No published Solidity source was found for this address");
    const response = await fetch(`https://api.github.com/repos/${job.repository}/git/trees/${job.commit}?recursive=1`, { signal: AbortSignal.timeout(20_000), headers: { accept: "application/vnd.github+json", "user-agent": "source-import" } });
    if (!response.ok) throw new Error(response.status === 404 ? "Repository or commit was not found" : `GitHub returned ${response.status}`);
    const { tree } = treeSchema.parse(await response.json());
    const blobs = new Map(tree.filter((t) => t.type === "blob").map((t) => [t.sha, t.path]));
    const files = Object.entries(bundle.input.sources).map(([path, { content }]) => {
      const match = blobs.get(gitBlobSha(content));
      return { path, status: match ? "identical" : isDependency(path) ? "dependency" : "different", repositoryPath: match ?? null };
    });
    const own = files.filter((f) => f.status !== "dependency");
    await db.sourceImport.update({ where: { id: job.id }, data: { status: "DONE", finishedAt: new Date(), files: files as Prisma.InputJsonValue, matched: own.filter((f) => f.status === "identical").length, total: own.length } });
  } catch (error) {
    log("import", "failed", { id: job.id, error: errorText(error) });
    await db.sourceImport.update({ where: { id: job.id }, data: { status: "FAILED", error: errorText(error), finishedAt: new Date() } });
  }
}
