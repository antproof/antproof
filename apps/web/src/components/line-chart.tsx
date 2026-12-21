"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { count } from "@/lib/format";

type Point = { at: string; block: string; value: number };
const TOP = 14;
const BOTTOM = 26;

export function LineChart({ title, points, height, digits }: { title: string; points: Point[]; height: number; digits: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const format = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 10_000 ? `${(n / 1000).toFixed(1)}K` : n.toLocaleString("en-US", { maximumFractionDigits: digits }));
  const values = points.map((p) => p.value);
  const high = Math.max(...values) * 1.08 || 1;
  const low = Math.min(...values);
  const base = low > high * 0.6 ? low * 0.98 : 0;
  const first = Date.parse(points[0]!.at);
  const span = Date.parse(points.at(-1)!.at) - first || 1;
  const plot = Math.max(0, width - 54);
  const x = (p: Point) => ((Date.parse(p.at) - first) / span) * plot;
  const y = (v: number) => TOP + (1 - (v - base) / (high - base || 1)) * (height - TOP - BOTTOM);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");
  const ticks = [base + (high - base) * 0.33, base + (high - base) * 0.66, high * 0.99];
  const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
  const current = points[at ?? points.length - 1]!;

  const move = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    setAt(points.reduce((best, p, i) => (Math.abs(x(p) - px) < Math.abs(x(points[best]!) - px) ? i : best), 0));
  };
  return (
    <figure className="panel p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="font-medium">{title}</span><button type="button" onClick={() => setTable(!table)} className="text-sm text-accent-ink underline-offset-4 hover:underline">{table ? "Chart" : "Table"}</button></figcaption>
      <p className="num mt-1 flex items-baseline gap-3"><span className="font-display text-[30px] leading-tight font-semibold">{format(current.value)}</span><span className="text-sm text-ink-3">Block {count(current.block)}{width > 0 && `, ${clock(current.at)}`}</span></p>
      <div ref={box} style={{ height }} className="mt-3">
        {table ? <div className="h-full overflow-auto"><table className="num w-full text-sm"><tbody className="divide-y divide-line">{[...points].reverse().map((p) => <tr key={p.block}><td className="py-1.5 text-ink-2">Block {count(p.block)}</td><td className="py-1.5 text-right">{format(p.value)}</td></tr>)}</tbody></table></div>
          : width > 0 && (
            <svg width={width} height={height} role="img" aria-label={`${title}, last 24 hours. Latest ${format(points.at(-1)!.value)}.`} tabIndex={0} onPointerMove={move} onPointerLeave={() => setAt(null)} onKeyDown={(e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); setAt((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + (e.key === "ArrowLeft" ? -1 : 1)))); } }} className="touch-pan-y">
              {ticks.map((t) => <g key={t}><line x1={0} x2={plot} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={width} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--ink-3)">{format(t)}</text></g>)}
              <path d={`${path}L${plot} ${height - BOTTOM}L0 ${height - BOTTOM}Z`} fill="var(--accent)" opacity={0.1} />
              <path d={path} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {[0, Math.floor(points.length / 2), points.length - 1].map((i, n) => <text key={i} x={x(points[i]!)} y={height - 6} fontSize={12} textAnchor={n === 0 ? "start" : n === 1 ? "middle" : "end"} fill="var(--ink-3)">{clock(points[i]!.at)}</text>)}
              {at !== null && <line x1={x(current)} x2={x(current)} y1={TOP} y2={height - BOTTOM} stroke="var(--ink-3)" />}
              <circle cx={x(current)} cy={y(current.value)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
            </svg>
          )}
      </div>
    </figure>
  );
}
