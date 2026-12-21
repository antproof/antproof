import { getAddress, type Address, type PublicClient } from "viem";
import { createChainClient, type ChainId } from "./chains.ts";
import { buildGraph } from "./graph.ts";
import { inspectContract, upgradeable, viewAt } from "./inspect.ts";
import { matchSource } from "./match.ts";
import { RULES, runRule } from "./rules.ts";
import type { Skill } from "./skills.ts";
import { fetchSource } from "./source.ts";
import type { AnalysisResult, Inspection, SourceStatus } from "./types.ts";

export const ANALYZER_VERSION = "1.0.0";

export type AnalyzeOptions = { chainId: ChainId; address: Address; skill: Skill; client?: PublicClient; onStep?: (step: string) => void };

export class NotAContractError extends Error {}

export async function analyze({ chainId, address, skill, client = createChainClient(chainId), onStep = () => {} }: AnalyzeOptions): Promise<AnalysisResult> {
  const target = getAddress(address);
  onStep("inspect");
  const block = await client.getBlock({ blockTag: "latest" });
  const view = viewAt(client, block.number);
  const { inspection, facts, code, effectiveCode } = await inspectContract(view, target);
  if (inspection.accountKind === "wallet" || inspection.accountKind === "delegated-wallet") throw new NotAContractError("This address is a wallet. Rule checks need a deployed contract.");

  onStep("source");
  const implementation = inspection.proxy.implementation;
  const [targetMatch, implementationMatch] = await Promise.all([
    // A minimal proxy has no source of its own.
    matchSource(target, code, inspection.proxy.kind === "minimal" ? null : await fetchSource(chainId, target)),
    implementation ? fetchSource(chainId, implementation).then((bundle) => matchSource(implementation, effectiveCode, bundle)) : null,
  ]);
  const logic = implementationMatch ?? targetMatch;
  const sourceStatus = combineStatus(inspection, targetMatch.report.status, implementationMatch?.report.status ?? null);

  onStep("rules");
  const graph = logic.output && logic.path && logic.report.contractName ? buildGraph(logic.output, logic.path, logic.report.contractName) : null;
  const ctx = { chainId, target, view, inspection, facts, graph, sourceStatus };
  const rules = await Promise.all(skill.rules.map((rule) => runRule(RULES[rule.id]!, ctx)));

  return {
    schema: "antproof.result/1",
    analyzer: ANALYZER_VERSION,
    chainId,
    target,
    block: { number: block.number.toString(), hash: block.hash, timestamp: Number(block.timestamp) },
    skill: { id: skill.id, version: skill.version, hash: skill.hash },
    inspection,
    source: { status: sourceStatus, target: targetMatch.report, implementation: implementationMatch?.report ?? null },
    rules,
  };
}

function combineStatus(inspection: Inspection, target: SourceStatus, implementation: SourceStatus | null): SourceStatus {
  if (!implementation) return target;
  if (implementation !== "EXACT_MATCH") return implementation;
  if (target === "MISMATCH") return "MISMATCH";
  return upgradeable(inspection.proxy.kind) ? "VERIFIED_UPGRADEABLE" : "EXACT_MATCH";
}
