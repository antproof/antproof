"use client";
import type { RuleResult, Verdict } from "@antproof/engine/client";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { VERDICT_LABEL } from "@/lib/format";
import { CopyButton } from "./address";
import { cx, VerdictMark } from "./ui";

const ORDER: Verdict[] = ["FAIL", "PASS", "UNKNOWN", "ERROR", "NOT_APPLICABLE"];

export function RuleList({ rules }: { rules: RuleResult[] }) {
  const [filter, setFilter] = useState<Verdict | null>(null);
  const [open, setOpen] = useState<string | null>(rules.find((r) => r.verdict === "FAIL")?.id ?? rules[0]?.id ?? null);
  const present = ORDER.filter((v) => rules.some((r) => r.verdict === v));
  const shown = [...rules].sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict)).filter((r) => !filter || r.verdict === filter);
  return (
    <div className="panel overflow-hidden">
      <div role="group" aria-label="Filter by verdict" className="flex gap-1 overflow-x-auto border-b border-line p-2">
        <FilterButton on={!filter} onClick={() => setFilter(null)}>All {rules.length}</FilterButton>
        {present.map((v) => <FilterButton key={v} on={filter === v} onClick={() => setFilter(v)}><VerdictMark verdict={v} size={18} />{VERDICT_LABEL[v]} {rules.filter((r) => r.verdict === v).length}</FilterButton>)}
      </div>
      <ul className="divide-y divide-line">
        {shown.map((rule) => {
          const active = open === rule.id;
          return (
            <li key={rule.id} id={rule.id}>
              <button type="button" aria-expanded={active} onClick={() => setOpen(active ? null : rule.id)} className="grid w-full grid-cols-[28px_minmax(0,1fr)_20px] items-start gap-x-3 px-4 py-4 text-left transition-colors hover:bg-raised/50 sm:px-5">
                <VerdictMark verdict={rule.verdict} size={26} />
                <span className="min-w-0 [overflow-wrap:anywhere]"><span className="font-display text-lg leading-tight font-semibold">{rule.title}</span><span className="sr-only">: {VERDICT_LABEL[rule.verdict]}</span><span className="mt-1 block text-ink-2">{rule.summary}</span></span>
                <ChevronDown size={18} strokeWidth={1.6} className={cx("mt-1 text-ink-3 transition-transform duration-200", active && "rotate-180")} />
              </button>
              <AnimatePresence initial={false}>
                {active && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                    <div className="px-4 pb-5 sm:pr-5 sm:pl-[60px]">
                      {rule.evidence.length > 0 && (
                        <ul className="divide-y divide-line rounded-xl border border-line">
                          {rule.evidence.map((e, i) => <li key={`${e.label}-${i}`} className="grid grid-cols-1 gap-x-4 px-3.5 py-2.5 text-sm sm:grid-cols-[92px_minmax(0,1fr)_minmax(0,1.3fr)_28px] sm:items-center"><span className="text-ink-3">{e.kind}</span><span className="[overflow-wrap:anywhere]">{e.label}</span><span className="font-mono text-[13px] text-ink-2 [overflow-wrap:anywhere]">{e.value}</span><span className="hidden sm:block"><CopyButton value={e.value} /></span></li>)}
                        </ul>
                      )}
                      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-3"><span className="font-mono text-[13px]">{rule.id}</span><span>{rule.limitation}</span></p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const FilterButton = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cx("num inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm transition-colors", on ? "bg-raised font-medium" : "text-ink-2 hover:text-ink")}>{children}</button>
);
