import type { SourceStatus, Verdict } from "@antproof/engine/client";

export const shortAddress = (value: string, lead = 6, tail = 4) => `${value.slice(0, lead)}…${value.slice(-tail)}`;
export const chainName = (id: number) => (id === 4663 ? "Robinhood Chain" : "Robinhood Testnet");
export const count = (n: number | bigint | string) => Number(n).toLocaleString("en-US");
export const VERDICT_LABEL: Record<Verdict, string> = { PASS: "Pass", FAIL: "Fail", UNKNOWN: "Unknown", NOT_APPLICABLE: "Not applicable", ERROR: "Read error" };
export const SOURCE_LABEL: Record<SourceStatus, string> = { EXACT_MATCH: "Exact match", VERIFIED_UPGRADEABLE: "Verified, upgradeable", MISMATCH: "Mismatch", UNCHECKED: "Unchecked", UNAVAILABLE: "No published source", FAILED: "Recompile failed" };

export function ago(iso: string | Date, now = Date.now()): string {
  const seconds = Math.max(1, Math.round((now - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86_400)}d ago`;
}
export const when = (iso: string | Date) => `${new Date(iso).toLocaleString("en-US", { timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })} UTC`;
