"use client";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { chainName, shortAddress } from "@/lib/format";
import { CATEGORIES } from "@/lib/inputs";
import { cx, SourceTag, VerdictBar } from "./ui";

type Row = { id: string; chainId: number; address: string; title: string; category: string; description: string | null; website: string | null; sourceStatus: string | null; passCount: number; failCount: number; unknownCount: number; errorCount: number };

export function DirectoryGrid({ rows }: { rows: unknown }) {
  const all = rows as Row[];
  const [category, setCategory] = useState<string | null>(null);
  const [text, setText] = useState("");
  const shown = all.filter((r) => (!category || r.category === category) && `${r.title} ${r.address} ${r.description ?? ""}`.toLowerCase().includes(text.trim().toLowerCase()));
  const categories = CATEGORIES.filter((c) => all.some((r) => r.category === c));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[null, ...categories].map((c) => <button key={c ?? "all"} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={cx("h-10 rounded-xl px-4 text-sm transition-colors", category === c ? "bg-ink text-bg" : "bg-raised text-ink-2 hover:text-ink")}>{c ?? "All"}</button>)}
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Filter by name or address" aria-label="Filter directory" className="field ml-auto w-full text-sm sm:w-[260px]" />
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((r) => (
          <li key={r.id} className="panel relative flex flex-col p-5 transition-colors hover:border-accent">
            <div className="flex items-start justify-between gap-3"><Link href={`/contract/${r.chainId}/${r.address}`} className="min-w-0 truncate font-display text-2xl leading-tight font-semibold after:absolute after:inset-0 after:rounded-[18px]">{r.title}</Link><SourceTag status={r.sourceStatus} /></div>
            <p className="mt-1 text-sm text-ink-3">{r.category} on {chainName(r.chainId)}, <span className="font-mono text-[13px]">{shortAddress(r.address)}</span></p>
            {r.description && <p className="mt-3 text-ink-2">{r.description}</p>}
            <div className="mt-auto pt-5"><VerdictBar {...r} /></div>
            {r.website && <a href={r.website} target="_blank" rel="noreferrer nofollow ugc" className="relative z-10 mt-3 inline-flex items-center gap-1.5 self-start text-sm font-medium text-accent-ink hover:underline">{new URL(r.website).hostname}<ExternalLink size={13} strokeWidth={1.75} /></a>}
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="panel halftone p-8 text-center text-ink-2">Nothing matches that filter. Clear it to see every project.</p>}
    </>
  );
}
