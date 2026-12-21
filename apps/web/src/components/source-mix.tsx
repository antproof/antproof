"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { SOURCE_LABEL } from "@/lib/format";
import type { SourceStatus } from "@antproof/engine/client";
import { cx } from "./ui";

const TEXT: Record<SourceStatus, string> = { EXACT_MATCH: "Published source compiles to the code that is running.", VERIFIED_UPGRADEABLE: "Source matches today, and an authority can replace the implementation.", MISMATCH: "Published source compiles to something else.", UNCHECKED: "Source is public in a language the recompiler does not cover.", UNAVAILABLE: "No source on Blockscout or Sourcify, so code rules stay unknown.", FAILED: "The published input did not compile." };

export function SourceMix({ rows }: { rows: { status: string; count: number }[] }) {
  const sorted = [...rows].sort((a, b) => b.count - a.count);
  const [active, setActive] = useState(sorted[0]?.status);
  const max = sorted[0]?.count ?? 1;
  const total = rows.reduce((n, r) => n + r.count, 0);
  if (!sorted.length) return null;
  return (
    <div className="panel grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-[1.6fr_1fr]">
      <ul>{sorted.map((r) => <li key={r.status}><button type="button" onMouseEnter={() => setActive(r.status)} onFocus={() => setActive(r.status)} onClick={() => setActive(r.status)} aria-pressed={active === r.status} className={cx("grid w-full items-center gap-x-4 gap-y-1 rounded-lg px-2 py-2.5 text-left sm:grid-cols-[180px_1fr]", active === r.status && "bg-raised/70")}><span className="text-sm">{SOURCE_LABEL[r.status as SourceStatus]}</span><span className="flex items-center gap-3"><motion.span initial={{ scaleX: 0.12 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="h-4 origin-left rounded-r-[4px] bg-accent" style={{ width: `${(r.count / max) * 82}%` }} /><span className="num text-sm font-medium">{r.count}</span></span></button></li>)}</ul>
      <div className="self-center" aria-live="polite"><p className="num font-display text-[52px] leading-none font-semibold">{Math.max(1, Math.round(((sorted.find((r) => r.status === active)?.count ?? 0) / total) * 100))}%</p><p className="mt-3 font-medium">{SOURCE_LABEL[active as SourceStatus]}</p><p className="mt-1 text-ink-2">{TEXT[active as SourceStatus]}</p></div>
    </div>
  );
}
