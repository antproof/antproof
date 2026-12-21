import { keccak256, stringToHex, toHex, zeroHash, type Hex } from "viem";
import type { AnalysisResult, Verdict } from "./types.ts";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const text = JSON.stringify(value);
    if (text === undefined) throw new TypeError("Value has no canonical JSON form");
    return text;
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

export const resultDigest = (result: AnalysisResult): Hex => keccak256(stringToHex(canonicalJson(result)));

const ORDER: Verdict[] = ["PASS", "FAIL", "UNKNOWN", "NOT_APPLICABLE", "ERROR"];

export function countVerdicts(result: Pick<AnalysisResult, "rules">): Record<Verdict, number> {
  const counts = { PASS: 0, FAIL: 0, UNKNOWN: 0, NOT_APPLICABLE: 0, ERROR: 0 };
  for (const rule of result.rules) counts[rule.verdict]++;
  return counts;
}

// Packs the five counts into one uint40, one byte each, in ORDER from the high byte down.
export function packVerdicts(result: Pick<AnalysisResult, "rules">): number {
  const counts = countVerdicts(result);
  return ORDER.reduce((packed, verdict) => packed * 256 + Math.min(counts[verdict], 255), 0);
}

export function unpackVerdicts(packed: number): Record<Verdict, number> {
  const out = { PASS: 0, FAIL: 0, UNKNOWN: 0, NOT_APPLICABLE: 0, ERROR: 0 };
  for (const verdict of [...ORDER].reverse()) {
    out[verdict] = packed % 256;
    packed = Math.floor(packed / 256);
  }
  return out;
}

export function toProofStruct(result: AnalysisResult, skillKey: Hex) {
  return {
    target: result.target,
    targetChainId: BigInt(result.chainId),
    inspectedBlock: BigInt(result.block.number),
    skillKey,
    skillHash: result.skill.hash,
    analyzer: toHex(result.analyzer, { size: 32 }),
    sourceHash: (result.source.implementation ?? result.source.target).sourceHash ?? zeroHash,
    runtimeHash: result.inspection.effectiveRuntimeHash,
    resultDigest: resultDigest(result),
    verdicts: packVerdicts(result),
  };
}
