import type { AnalysisResult } from "@antproof/engine/client";
import { findProof } from "@/lib/checks";
import { count } from "@/lib/format";
import { hashInput } from "@/lib/inputs";
import { ogImage, OG_SIZE } from "@/lib/og";
import { label } from "@/lib/queries";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "ANTPROOF onchain proof";
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const id = hashInput.safeParse((await params).id);
  const proof = id.success ? await findProof(id.data) : null;
  if (!proof) return ogImage({ title: "Proof not on file", line: "Check any contract on Robinhood Chain" });
  const result = proof.analysis?.result as unknown as AnalysisResult | undefined;
  return ogImage({ title: label({ ...proof.analysis, address: proof.target }), line: `${proof.label === "OFFICIAL" ? "Official" : "Community"} proof, recorded in block ${count(proof.blockNumber)}`, ...(result ? { check: { result, digest: proof.resultDigest, recorded: true } } : {}) });
}
