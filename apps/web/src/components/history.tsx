"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client-api";
import { count, when } from "@/lib/format";
import { ChangeTable } from "./check-view";
import { cx, VerdictBar } from "./ui";

type Row = { id: string; skillId: string; blockNumber: string | null; finishedAt: string | null; passCount: number; failCount: number; unknownCount: number; errorCount: number; digest: string | null };

export function History({ checks }: { checks: unknown }) {
  const rows = checks as Row[];
  const [picked, setPicked] = useState<string[]>(rows.length > 1 && rows[0]!.skillId === rows[1]!.skillId ? [rows[1]!.id, rows[0]!.id] : []);
  const chosen = rows.filter((r) => picked.includes(r.id)).sort((a, b) => Number(a.blockNumber) - Number(b.blockNumber));
  const [before, after] = chosen;
  const { data, error } = useQuery({ queryKey: ["compare", before?.id, after?.id], enabled: chosen.length === 2, queryFn: () => api<{ changes: { field: string; before: string; after: string }[] }>(`/api/v1/compare?before=${before!.id}&after=${after!.id}`) });
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));
  return (
    <div className="space-y-4">
      <ul className="panel divide-y divide-line overflow-hidden">
        {rows.map((r) => (
          <li key={r.id} className={cx("grid items-center gap-x-5 gap-y-2 px-4 py-3 transition-colors sm:grid-cols-[24px_150px_1fr_130px_170px] sm:px-5", picked.includes(r.id) && "bg-raised/60")}>
            {rows.length > 1 && <input type="checkbox" checked={picked.includes(r.id)} onChange={() => toggle(r.id)} aria-label={`Compare the check at block ${r.blockNumber}`} className="size-4 accent-[var(--accent)]" />}
            <Link href={`/check/${r.id}`} className="num font-medium text-accent-ink underline-offset-4 hover:underline">Block {count(r.blockNumber ?? 1)}</Link>
            <VerdictBar {...r} /><span className="font-mono text-[13px] text-ink-2">{r.skillId}</span><span className="text-sm text-ink-3 sm:text-right">{r.finishedAt && when(r.finishedAt)}</span>
          </li>
        ))}
      </ul>
      {rows.length > 1 && chosen.length < 2 && <p className="text-ink-2">Select two checks to compare them side by side.</p>}
      {error && <p role="alert" className="text-fail-ink">{error.message}</p>}
      {data && (data.changes.length ? <ChangeTable changes={data.changes} /> : <p className="panel p-5 text-ink-2">Block {count(before!.blockNumber!)} and block {count(after!.blockNumber!)} agree on code, control and every verdict.</p>)}
    </div>
  );
}
