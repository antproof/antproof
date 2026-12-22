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

const INK: Record<Verdict, string> = { PASS: "#146350", FAIL: "#a82c17", UNKNOWN: "#4a4845", NOT_APPLICABLE: "#5c5955", ERROR: "#4a4845" };

export type SlipData = { title: string; subtitle: string; block: string; digest: string; recorded: boolean; rules: { id: string; title: string; verdict: Verdict }[] };
// A slip without verdicts is a check still in the queue: its rows are the steps ahead and `mark` names the stamp.
export type QueuedSlip = Omit<SlipData, "block" | "rules"> & { block?: string; mark?: string; rules: { id: string; title: string; verdict?: Verdict }[] };

export function Slip({ data, className = "", compact = false, stamped = true }: { data: SlipData | QueuedSlip; className?: string; compact?: boolean; stamped?: boolean }) {
  const mark = <span className={`stamp stamp-mark text-sm text-[#a83400] ${compact ? "absolute right-4 bottom-9" : ""}`}>{("mark" in data && data.mark) || (data.recorded ? "Onchain" : "Checked")}</span>;
  return (
    <div className={`slip ${compact ? "slip-compact relative" : ""} ${className}`} data-stamped={stamped}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><p className={`truncate font-display leading-none font-semibold ${compact ? "text-xl" : "text-2xl"}`}>{data.title}</p><p className="mt-1.5 truncate font-mono text-xs text-[#5c5955]">{data.subtitle}</p></div>
        <Ant className={`${compact ? "size-5" : "size-7"} shrink-0 text-[#d66f47]`} />
      </div>
      <ul className={`border-y border-dashed border-[#17130f]/25 ${compact ? "mt-3 py-1.5" : "mt-4 py-2"}`}>
        {data.rules.map((r) => (
          <li key={r.id} className={`flex items-baseline justify-between gap-3 ${compact ? "py-0.5 text-[12.5px]" : "py-1 text-[13px]"}`}><span className="truncate">{r.title}</span><span className="shrink-0 font-mono font-medium" style={{ color: r.verdict ? INK[r.verdict] : "#5c5955" }}>{r.verdict ? VERDICT_LABEL[r.verdict] : "Queued"}</span></li>
        ))}
      </ul>
      {compact ? (
        <>
          <p className="mt-2.5 font-mono text-xs leading-5 whitespace-nowrap text-[#4a4845]">{data.block ? `Block ${data.block}` : "Next block"}</p>
          <div className="mt-2 flex"><DigestBars digest={data.digest} height={24} /></div>
          {mark}
        </>
      ) : (
        <>
          <div className="mt-3 flex items-end justify-between gap-4">
            <p className="font-mono text-xs leading-5 text-[#4a4845]">Block {data.block}<br />{data.digest.slice(0, 18)}…</p>
            {mark}
          </div>
          <div className="mt-3"><DigestBars digest={data.digest} /></div>
        </>
      )}
    </div>
  );
}
