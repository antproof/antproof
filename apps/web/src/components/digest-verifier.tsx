"use client";
import { antProofRecorderAbi } from "@antproof/protocol";
import { useMutation } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { keccak256, stringToHex, type Hex } from "viem";
import { usePublicClient } from "wagmi";
import { Ant } from "./logo";
import { useSite } from "./providers";
import { Button, VerdictMark } from "./ui";

// Hashes the raw bytes here and reads the recorder directly, so the page's own claims are not part of the check.
export function DigestVerifier({ proofId, digest, checkId }: { proofId: string; digest: string; checkId?: string }) {
  const { recorder } = useSite();
  const client = usePublicClient();
  const verify = useMutation({
    mutationFn: async () => {
      const entry = await client!.readContract({ address: recorder, abi: antProofRecorderAbi, functionName: "getProof", args: [proofId as Hex] });
      const steps = [{ name: "Recorder returns this digest", ok: entry.resultDigest === digest, value: entry.resultDigest }];
      if (checkId) {
        const response = await fetch(`/api/v1/checks/${checkId}/result`);
        if (!response.ok) throw new Error("The raw result could not be loaded.");
        const local = keccak256(stringToHex(await response.text()));
        steps.push({ name: "Raw result hashes to the same digest", ok: local === entry.resultDigest, value: local });
      }
      return steps;
    },
  });
  return (
    <div className="panel halftone p-5 sm:p-6">
      <h2 className="text-2xl">Verify it yourself</h2>
      <p className="mt-2 text-ink-2">Your browser reads the recorder contract, hashes the raw result and compares the two.</p>
      <Button className="mt-4" onClick={() => verify.mutate()} disabled={verify.isPending}>{verify.isPending ? <Ant spin /> : <ShieldCheck size={17} strokeWidth={1.75} />}{verify.isPending ? "Reading chain" : "Verify now"}</Button>
      <ul aria-live="polite" className="mt-4 space-y-2">{verify.data?.map((s) => <li key={s.name} className="rise flex items-start gap-3 rounded-xl border border-line bg-surface p-3"><VerdictMark verdict={s.ok ? "PASS" : "FAIL"} /><span className="min-w-0"><span className="block font-medium">{s.name}</span><span className="block font-mono text-[13px] text-ink-2 [overflow-wrap:anywhere]">{s.value}</span></span></li>)}</ul>
      {verify.error && <p role="alert" className="mt-3 text-sm text-fail-ink">{verify.error.message}</p>}
    </div>
  );
}
