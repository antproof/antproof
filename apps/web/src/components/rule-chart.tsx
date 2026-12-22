"use client";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useState } from "react";
import type { RuleStat } from "@/lib/queries";
import { cx, VerdictMark } from "./ui";

const SERIES = [["PASS", "Pass", "bg-pass"], ["FAIL", "Fail", "bg-fail"], ["UNKNOWN", "Unknown", "bg-mute"]] as const;

export function RuleChart({ rules }: { rules: RuleStat[] }) {
  const [active, setActive] = useState(rules.find((r) => r.id === "supply.fixed")?.id ?? rules[0]?.id);
  const [table, setTable] = useState(false);
  const rule = rules.find((r) => r.id === active);
  if (!rule) return null;
  const total = (r: RuleStat) => r.counts.PASS + r.counts.FAIL + r.counts.UNKNOWN;
  const lead = (r: RuleStat) => {
    const [key, name] = r.counts.PASS ? SERIES[0] : r.counts.FAIL ? SERIES[1] : SERIES[2];
    return `${r.counts[key]} ${name.toLowerCase()}`;
  };
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.7fr_1fr]">
      <div className="panel p-4 sm:p-10">
        <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-2">
          <span className="text-ink-3">Contracts per verdict</span>{SERIES.map(([key, name, color]) => <span key={key} className="inline-flex items-center gap-2"><span className={cx("size-2.5 rounded-[3px]", color)} />{name}</span>)}
          <button type="button" onClick={() => setTable(!table)} className="ml-auto font-medium text-accent-ink underline-offset-4 hover:underline">{table ? "Show chart" : "Show table"}</button>
        </div>
        {table ? (
          <table className="num w-full text-left text-sm"><thead className="text-ink-3"><tr><th className="py-2 font-normal">Rule</th>{SERIES.map(([key, name]) => <th key={key} className="py-2 text-right font-normal">{name}</th>)}</tr></thead><tbody className="divide-y divide-line">{rules.map((r) => <tr key={r.id}><td className="py-2 pr-3">{r.title}</td>{SERIES.map(([key]) => <td key={key} className="py-2 text-right">{r.counts[key] || "none"}</td>)}</tr>)}</tbody></table>
        ) : (
          <ul>
            {rules.map((r) => (
              <li key={r.id}>
                <button type="button" onMouseEnter={() => setActive(r.id)} onFocus={() => setActive(r.id)} onClick={() => setActive(r.id)} aria-pressed={r.id === active} className={cx("grid w-full items-center gap-x-4 gap-y-1.5 rounded-full px-4 py-3 text-left transition-colors sm:grid-cols-[250px_1fr_92px]", r.id === active ? "bg-raised" : "")}>
                  <span className={cx("text-sm", r.id === active ? "font-medium" : "text-ink-2")}>{r.title}</span>
                  <span className="flex h-4 gap-0.5">{SERIES.filter(([key]) => r.counts[key]).map(([key, , color]) => <span key={key} className={cx("rounded-[4px]", color)} style={{ width: `${(r.counts[key] / total(r)) * 100}%` }} />)}</span>
                  <span className="num hidden text-right text-sm text-ink-3 sm:block">{lead(r)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="rounded-[40px] bg-[#070607] p-8 text-[#f2f1ee] sm:p-10 dark:border dark:border-line" style={{ backgroundImage: "radial-gradient(circle, #1c1a1c 2.6px, transparent 3.2px)", backgroundSize: "12px 12px" }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={rule.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            <p className="font-mono text-[13px] text-[#ff8a4c]">{rule.id}</p>
            <h3 className="mt-3 text-[clamp(28px,2vw,40px)] leading-none">{rule.question}</h3>
            <p className="mt-4 text-[#c9c7c2]">Asked of <span className="num font-medium text-[#f2f1ee]">{total(rule)}</span> contracts. {SERIES.filter(([k]) => rule.counts[k]).map(([k, n]) => `${rule.counts[k]} ${n.toLowerCase()}`).join(", ")}.</p>
            <ul className="mt-5 space-y-1">{rule.examples.map((e) => <li key={e.href}><Link href={e.href} className="flex items-center gap-3 rounded-full bg-white/10 px-4 py-3 transition-colors hover:bg-white/20"><VerdictMark verdict={e.verdict} /><span className="truncate font-medium">{e.label}</span></Link></li>)}</ul>
            <p className="mt-6 border-t border-dotted border-white/30 pt-5 text-sm text-[#c9c7c2]"><span className="font-medium text-[#f2f1ee]">How far it reaches.</span> {rule.limitation}</p>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
