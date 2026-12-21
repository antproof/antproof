import type { AnalysisResult, RuleResult, Verdict } from "@antproof/engine/client";
import type { SlipData } from "@/components/slip";
import { chainName, count } from "./format";

const RANK: Record<Verdict, number> = { FAIL: 0, PASS: 1, UNKNOWN: 2, ERROR: 3, NOT_APPLICABLE: 4 };

// Shows both sides of a result: at most half the rows are fails when there are passes to show.
function mixed(rules: RuleResult[], rows: number): RuleResult[] {
  const sorted = [...rules].sort((a, b) => RANK[a.verdict] - RANK[b.verdict]);
  const fails = sorted.filter((r) => r.verdict === "FAIL").slice(0, Math.ceil(rows / 2));
  const picked = [...fails, ...sorted.filter((r) => r.verdict !== "FAIL")].slice(0, rows);
  return picked.length === rows ? picked : sorted.slice(0, rows);
}

export function slipData(result: AnalysisResult, digest: string, recorded: boolean, rows = 5): SlipData {
  const { token } = result.inspection;
  return {
    title: token?.symbol ?? (result.source.implementation ?? result.source.target).contractName ?? "Contract",
    subtitle: `${result.skill.id}@${result.skill.version} on ${chainName(result.chainId)}`,
    block: count(result.block.number),
    digest,
    recorded,
    rules: mixed(result.rules, rows).map(({ id, title, verdict }) => ({ id, title, verdict })),
  };
}
