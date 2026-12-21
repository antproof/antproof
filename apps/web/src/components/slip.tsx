import type { Verdict } from "@antproof/engine/client";
import { Ant } from "./logo";
import { VERDICT_LABEL } from "@/lib/format";

// Bar widths come from the digest bytes, so every result prints its own code.
export function DigestBars({ digest, height = 34 }: { digest: string; height?: number }) {
  const bytes = digest.slice(2).match(/../g)?.map((b) => parseInt(b, 16)) ?? [];
  let x = 0;
  const bars = bytes.flatMap((byte) => [byte >> 4, byte & 15].map((n) => {
    const width = 1 + (n & 3);
    const bar = { x, width };
    x += width + 1 + (n >> 2);
    return bar;
  }));
  return <svg viewBox={`0 0 ${x} 10`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>{bars.map((b) => <rect key={b.x} x={b.x} width={b.width} height="10" fill="currentColor" />)}</svg>;
}

const INK: Record<Verdict, string> = { PASS: "#146350", FAIL: "#a82c17", UNKNOWN: "#574d42", NOT_APPLICABLE: "#71665a", ERROR: "#574d42" };

export type SlipData = { title: string; subtitle: string; block: string; digest: string; recorded: boolean; rules: { id: string; title: string; verdict: Verdict }[] };

export function Slip({ data, className = "" }: { data: SlipData; className?: string }) {
  return (
    <div className={`slip ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className="truncate font-display text-2xl leading-none font-semibold">{data.title}</p><p className="mt-1.5 font-mono text-xs text-[#71665a]">{data.subtitle}</p></div>
        <Ant className="size-7 text-[#d66f47]" />
      </div>
      <ul className="mt-4 border-y border-dashed border-[#17130f]/25 py-2">
        {data.rules.map((r) => (
          <li key={r.id} className="flex items-baseline justify-between gap-3 py-1 text-[13px]"><span className="truncate">{r.title}</span><span className="shrink-0 font-mono font-medium" style={{ color: INK[r.verdict] }}>{VERDICT_LABEL[r.verdict]}</span></li>
        ))}
      </ul>
      <div className="mt-3 flex items-end justify-between gap-4">
        <p className="font-mono text-xs leading-5 text-[#574d42]">Block {data.block}<br />{data.digest.slice(0, 18)}…</p>
        <span className="stamp text-sm text-[#a3431d]">{data.recorded ? "Onchain" : "Checked"}</span>
      </div>
      <div className="mt-3"><DigestBars digest={data.digest} /></div>
    </div>
  );
}
