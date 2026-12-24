import "server-only";
import { countVerdicts, type AnalysisResult, type Verdict } from "@antproof/engine/client";
import { SKILLS } from "@antproof/engine/skills";
import type { Address } from "viem";
import { checkSummary } from "./checks";
import { getServer } from "./server";
import { slipData } from "./slip-data";

export type FeedItem = { id: string; kind: "check" | "change" | "record"; at: string; chainId: number; address: string; title: string; detail: string; href: string };

export const label = (row: { symbol?: string | null; name?: string | null; address: string }) => row.symbol ?? row.name ?? "Unnamed contract";

export async function latestChecks(take = 6, where: { chainId?: number; address?: string } = {}) {
  return getServer().db.analysis.findMany({ where: { status: "DONE", skillId: { not: "source-match" }, ...where }, orderBy: { finishedAt: "desc" }, distinct: ["chainId", "address"], take, select: checkSummary });
}

// Tickets for the hero belt: the latest finished checks that carry a digest, one per contract, with their verdict counts.
const TALLY: Verdict[] = ["FAIL", "PASS", "UNKNOWN", "ERROR"];
export async function heroSlips(take = 6) {
  const rows = await getServer().db.analysis.findMany({
    where: { status: "DONE", skillId: { not: "source-match" }, digest: { not: null } },
    orderBy: { finishedAt: "desc" }, distinct: ["chainId", "address"], take,
    select: { id: true, result: true, digest: true, _count: { select: { proofs: true } } },
  });
  return rows.flatMap(({ id, result, digest, _count }) => {
    if (!result || !digest) return [];
    const r = result as unknown as AnalysisResult;
    const counts = countVerdicts(r);
    const tally = TALLY.filter((v) => counts[v] > 0).map((v) => [v, counts[v]] as [Verdict, number]);
    const { title, block } = slipData(r, digest, false, 0);
    return tally.length ? [{ id, title, block, digest, recorded: _count.proofs > 0, tally }] : [];
  });
}

export async function getFeed(take = 14): Promise<FeedItem[]> {
  const { db } = getServer();
  const [checks, changes, proofs] = await Promise.all([
    db.analysis.findMany({ where: { status: "DONE" }, orderBy: { finishedAt: "desc" }, take, select: checkSummary }),
    db.change.findMany({ orderBy: { createdAt: "desc" }, take, include: { analysis: { select: { symbol: true, name: true } } } }),
    db.proof.findMany({ orderBy: { recordedAt: "desc" }, take, include: { analysis: { select: { symbol: true, name: true } } } }),
  ]);
  return [
    ...checks.map((c): FeedItem => ({ id: c.id, kind: "check", at: c.finishedAt!.toISOString(), chainId: c.chainId, address: c.address, title: label(c), detail: verdictLine(c), href: `/check/${c.id}` })),
    ...changes.map((c): FeedItem => ({ id: c.id, kind: "change", at: c.createdAt.toISOString(), chainId: c.chainId, address: c.address, title: label({ ...c.analysis, address: c.address }), detail: `${c.field}: ${short(c.before)} to ${short(c.after)}`, href: `/contract/${c.chainId}/${c.address}` })),
    ...proofs.map((p): FeedItem => ({ id: p.id, kind: "record", at: p.recordedAt.toISOString(), chainId: p.targetChainId, address: p.target, title: label({ ...p.analysis, address: p.target }), detail: `${p.label === "OFFICIAL" ? "Official" : "Community"} proof recorded in block ${Number(p.blockNumber).toLocaleString("en-US")}`, href: `/proof/${p.id}` })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, take);
}

const short = (value: string) => (value.length > 26 ? `${value.slice(0, 14)}…` : value);
const verdictLine = (c: { passCount: number; failCount: number; unknownCount: number; errorCount: number }) =>
  [[c.passCount, "pass"], [c.failCount, "fail"], [c.unknownCount, "unknown"], [c.errorCount, "error"]].filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(", ");

// Without a chainId these count every network the deployment has checked.
export async function getStats(chainId?: number) {
  const { db } = getServer();
  const done = { status: "DONE" as const, chainId };
  const [contracts, totals, proofs, changes] = await Promise.all([
    db.analysis.findMany({ where: done, distinct: ["chainId", "address"], select: { id: true } }),
    db.analysis.aggregate({ where: done, _count: true, _sum: { passCount: true, failCount: true, unknownCount: true, naCount: true, errorCount: true } }),
    db.proof.count({ where: { targetChainId: chainId } }),
    db.change.count({ where: { chainId } }),
  ]);
  const sum = totals._sum;
  return { contracts: contracts.length, checks: totals._count, verdicts: (sum.passCount ?? 0) + (sum.failCount ?? 0) + (sum.unknownCount ?? 0) + (sum.naCount ?? 0) + (sum.errorCount ?? 0), proofs, changes, rules: new Set(SKILLS.flatMap((s) => s.rules.map((r) => r.id))).size };
}

export type RuleStat = { id: string; title: string; question: string; limitation: string; counts: Record<Verdict, number>; examples: { label: string; verdict: Verdict; href: string }[] };

export async function getRuleStats(chainId?: number): Promise<RuleStat[]> {
  const rows = await getServer().db.analysis.findMany({ where: { status: "DONE", chainId }, orderBy: { finishedAt: "desc" }, distinct: ["chainId", "address", "skillId"], take: 300, select: { id: true, address: true, chainId: true, name: true, symbol: true, result: true } });
  const stats = new Map<string, RuleStat>();
  for (const skill of SKILLS) for (const rule of skill.rules) stats.set(rule.id, { id: rule.id, title: rule.title, question: rule.question, limitation: rule.limitation, counts: countVerdicts({ rules: [] }), examples: [] });
  const seen = new Set<string>();
  for (const row of rows) {
    for (const rule of (row.result as unknown as AnalysisResult).rules) {
      const stat = stats.get(rule.id);
      const key = `${row.chainId}:${row.address}:${rule.id}`;
      if (!stat || seen.has(key)) continue;
      seen.add(key);
      stat.counts[rule.verdict]++;
      if (stat.examples.length < 4 && ["PASS", "FAIL"].includes(rule.verdict)) stat.examples.push({ label: label(row), verdict: rule.verdict, href: `/check/${row.id}` });
    }
  }
  return [...stats.values()].filter((s) => s.counts.PASS + s.counts.FAIL + s.counts.UNKNOWN > 0);
}

export async function getContract(chainId: number, address: Address) {
  const { db } = getServer();
  const [checks, changes, proofs, imports, listing] = await Promise.all([
    db.analysis.findMany({ where: { chainId, address, status: "DONE" }, orderBy: { finishedAt: "desc" }, take: 50, select: checkSummary }),
    db.change.findMany({ where: { chainId, address }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.proof.findMany({ where: { targetChainId: chainId, target: address }, orderBy: { recordedAt: "desc" }, take: 50 }),
    db.sourceImport.findMany({ where: { chainId, address }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.listing.findUnique({ where: { chainId_address: { chainId, address } } }),
  ]);
  return { checks, changes, proofs, imports, listing };
}

// One row per contract: the source status its latest check found.
export async function getSourceMix(chainId: number) {
  const rows = await getServer().db.analysis.findMany({ where: { status: "DONE", chainId, sourceStatus: { not: null } }, orderBy: { finishedAt: "desc" }, distinct: ["address"], select: { sourceStatus: true } });
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.sourceStatus!, (counts.get(r.sourceStatus!) ?? 0) + 1);
  return [...counts].map(([status, count]) => ({ status, count }));
}

const BUCKET_MS = 15 * 60_000;
const BLOCKS_PER_SAMPLE = 20;

export async function getNetwork(chainId: number) {
  const samples = await getServer().db.networkSample.findMany({ where: { chainId, timestamp: { gt: new Date(Date.now() - 86_400_000) } }, orderBy: { timestamp: "asc" } });
  // Live samples are denser than the backfill, so both are averaged into equal time buckets.
  const buckets = new Map<number, typeof samples>();
  for (const sample of samples) {
    const slot = Math.floor(sample.timestamp.getTime() / BUCKET_MS);
    buckets.set(slot, [...(buckets.get(slot) ?? []), sample]);
  }
  return [...buckets.values()].map((group) => {
    const last = group.at(-1)!;
    const mean = (pick: (s: typeof last) => number) => group.reduce((sum, s) => sum + pick(s), 0) / group.length;
    return { at: last.timestamp.toISOString(), block: last.blockNumber.toString(), txPerBlock: mean((s) => s.txCount / BLOCKS_PER_SAMPLE), gasPerBlock: mean((s) => Number(s.gasUsed) / BLOCKS_PER_SAMPLE), baseFeeGwei: mean((s) => Number(s.baseFeeWei) / 1e9) };
  });
}
