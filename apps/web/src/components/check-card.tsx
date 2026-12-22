import Link from "next/link";
import { ago, chainName, shortAddress } from "@/lib/format";
import { DigestBars } from "./slip";
import { cx, SourceTag, VerdictBar, type Counts } from "./ui";

export type CheckRow = Counts & { id: string; chainId: number; address: string; skillId: string; name: string | null; symbol: string | null; sourceStatus: string | null; digest: string | null; finishedAt: Date | null };

// A failing rule paints the cover orange; a clean sheet goes black with orange dots.
export function CheckCard({ check }: { check: CheckRow }) {
  const title = check.symbol ?? check.name ?? "Unnamed contract";
  const hot = check.failCount > 0;
  return (
    <Link href={`/check/${check.id}`} className="group flex flex-col rounded-[40px] bg-surface p-3 transition-transform duration-300 ease-out hover:-translate-y-1 dark:border dark:border-line">
      <div className={cx("relative flex h-[190px] flex-col justify-between overflow-hidden rounded-[30px] p-6", hot ? "bg-accent" : "bg-[#070607] dark:ring-1 dark:ring-line", "text-white")} style={{ backgroundImage: `radial-gradient(circle, ${hot ? "var(--accent-deep)" : "rgb(214 111 71 / 0.4)"} 2.6px, transparent 3.2px)`, backgroundSize: "12px 12px" }}>
        <p className="truncate font-display text-[44px] leading-none font-extrabold [font-variation-settings:'wdth'_78]">{title}</p>
        {check.digest && <DigestBars digest={check.digest} height={34} />}
      </div>
      <div className="flex flex-1 flex-col px-4 pt-5 pb-3">
        <div className="flex items-center justify-between gap-3"><SourceTag status={check.sourceStatus} /><span className="font-mono text-[13px] text-ink-3">{shortAddress(check.address)}</span></div>
        <div className="mt-5"><VerdictBar {...check} /></div>
        <p className="mt-auto flex justify-between gap-3 pt-4 text-[14px] text-ink-3"><span>{chainName(check.chainId)}</span><span>{check.finishedAt && ago(check.finishedAt)}</span></p>
      </div>
    </Link>
  );
}
