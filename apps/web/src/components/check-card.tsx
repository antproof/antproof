import Link from "next/link";
import { ago, chainName, shortAddress } from "@/lib/format";
import { DigestBars } from "./slip";
import { SourceTag, VerdictBar, type Counts } from "./ui";

export type CheckRow = Counts & { id: string; chainId: number; address: string; skillId: string; name: string | null; symbol: string | null; sourceStatus: string | null; digest: string | null; finishedAt: Date | null };

export const CheckCard = ({ check }: { check: CheckRow }) => (
  <Link href={`/check/${check.id}`} className="panel group flex flex-col p-5 transition-colors hover:border-accent">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0"><p className="truncate font-display text-2xl leading-tight font-semibold">{check.symbol ?? check.name ?? shortAddress(check.address)}</p><p className="mt-1 font-mono text-[13px] text-ink-3">{shortAddress(check.address)}</p></div>
      <SourceTag status={check.sourceStatus} />
    </div>
    <div className="my-5"><VerdictBar {...check} /></div>
    <div className="mt-auto text-ink-3 transition-colors group-hover:text-accent">{check.digest && <DigestBars digest={check.digest} height={18} />}</div>
    <p className="mt-3 flex justify-between gap-3 text-[13px] text-ink-3"><span>{chainName(check.chainId)}</span><span>{check.finishedAt && ago(check.finishedAt)}</span></p>
  </Link>
);
