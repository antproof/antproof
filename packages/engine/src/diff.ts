import { describeActor } from "./rules.ts";
import type { AnalysisResult } from "./types.ts";

export type FieldChange = { field: string; before: string; after: string };

function snapshot(result: AnalysisResult): Record<string, string> {
  const { inspection, source, rules } = result;
  return {
    "Runtime code": inspection.runtimeHash,
    Implementation: inspection.proxy.implementation ?? "none",
    "Proxy admin": inspection.proxy.admin ?? "none",
    "Upgrade authority": inspection.proxy.authority ? describeActor(inspection.proxy.authority) : "none",
    Owner: inspection.owner ? describeActor(inspection.owner) : "none",
    Roles: inspection.roles.holders.map((h) => `${h.name} ${h.holder}`).join(", ") || "none",
    Source: source.status,
    ...Object.fromEntries(rules.map((rule) => [`Rule ${rule.id}`, rule.verdict])),
  };
}

export function diffResults(before: AnalysisResult, after: AnalysisResult): FieldChange[] {
  const a = snapshot(before);
  const b = snapshot(after);
  return Object.keys(b).filter((field) => field in a && a[field] !== b[field]).map((field) => ({ field, before: a[field]!, after: b[field]! }));
}
