import type { AnalysisResult } from "@antproof/engine/client";
import { getCheck } from "@/lib/checks";
import { uuidInput } from "@/lib/inputs";
import { ogImage, OG_SIZE } from "@/lib/og";
import { label } from "@/lib/queries";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "ANTPROOF rule check result";
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = uuidInput.safeParse((await params).id);
  const check = id.success ? await getCheck(id.data).catch(() => null) : null;
  if (!check?.result || !check.digest) return ogImage({ title: "Checking the rules", line: "The result prints here in a few seconds" });
  return ogImage({ title: label(check), line: "Rules checked on Robinhood Chain, with evidence for every line", check: { result: check.result as AnalysisResult, digest: check.digest, recorded: check.proofs.length > 0 } });
}
