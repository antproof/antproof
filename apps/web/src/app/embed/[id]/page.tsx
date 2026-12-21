import type { AnalysisResult } from "@antproof/engine/client";
import { notFound } from "next/navigation";
import { Slip } from "@/components/slip";
import { getCheck } from "@/lib/checks";
import { env } from "@/lib/env";
import { uuidInput } from "@/lib/inputs";
import { slipData } from "@/lib/slip-data";

export default async function Embed({ params }: { params: Promise<{ id: string }> }) {
  const id = uuidInput.safeParse((await params).id);
  const check = id.success ? await getCheck(id.data).catch(() => null) : null;
  if (!check?.result || !check.digest) notFound();
  const proof = check.proofs[0];
  return <a href={`${env().PUBLIC_URL}${proof ? `/proof/${proof.id}` : `/check/${check.id}`}`} target="_blank" rel="noreferrer" className="mx-auto block w-full max-w-[360px] p-2"><Slip data={slipData(check.result as AnalysisResult, check.digest, !!proof)} /></a>;
}
