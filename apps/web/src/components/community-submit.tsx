"use client";
import { resultDigest, type AnalysisResult } from "@antproof/engine/client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Hex } from "viem";
import { post, api } from "@/lib/client-api";
import { shortAddress } from "@/lib/format";
import { Hash } from "./address";
import { Ant } from "./logo";
import { Button, Facts } from "./ui";
import { STAGE_LABEL, useRecord } from "./use-record";

function parse(text: string): { result: AnalysisResult; digest: Hex } | { error: string } | null {
  if (!text.trim()) return null;
  try {
    const result = JSON.parse(text) as AnalysisResult;
    if (result.schema !== "antproof.result/1" || !result.rules?.length || !result.skill?.id || !result.block?.number) return { error: "This is not an antproof.result/1 document." };
    return { result, digest: resultDigest(result) };
  } catch {
    return { error: "This is not valid JSON." };
  }
}

export function CommunitySubmit({ proofId }: { proofId?: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const record = useRecord();
  const router = useRouter();
  const parsed = useMemo(() => parse(text), [text]);
  const valid = parsed && "result" in parsed ? parsed : null;
  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      let id = proofId ?? null;
      if (!id) {
        const { skills } = await api<{ skills: { id: string; version: string; key: Hex }[] }>("/api/v1/skills");
        const skill = skills.find((s) => s.id === valid.result.skill.id && s.version === valid.result.skill.version);
        if (!skill) throw new Error("The result uses a skill version that is not in the registry.");
        id = await record.recordCommunity(valid.result, skill.key);
      }
      if (!id) return;
      await post("/api/v1/reports", { proofId: id, result: valid.result });
      router.push(`/proof/${id}`);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const message = error ?? record.error ?? (parsed && "error" in parsed ? parsed.error : null);
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
      <div className="panel p-3"><label htmlFor="result" className="sr-only">Result JSON</label><textarea id="result" value={text} onChange={(e) => setText(e.target.value)} rows={18} spellCheck={false} placeholder='{ "schema": "antproof.result/1", … }' className="w-full resize-y rounded-xl bg-transparent p-3 font-mono text-[13px] leading-6 placeholder:text-ink-3" /></div>
      <div className="panel halftone p-5 sm:p-6">
        <h2 className="text-2xl">{valid ? "Ready to record" : "What happens next"}</h2>
        {valid ? <div className="mt-3"><Facts rows={[["Contract", shortAddress(valid.result.target)], ["Skill", `${valid.result.skill.id}@${valid.result.skill.version}`], ["Block", valid.result.block.number], ["Digest", <Hash key="d" value={valid.digest} />]]} /></div>
          : <ol className="mt-3 space-y-3 text-ink-2"><li>Your browser hashes the canonical JSON.</li><li>Your wallet records the digest with a community label.</li><li>We rerun the same skill and publish whether the verdicts agree.</li></ol>}
        <Button tone="accent" className="mt-5" disabled={!valid || busy} onClick={submit}>{busy && <Ant spin />}{busy ? STAGE_LABEL[record.stage === "idle" ? "signing" : record.stage] : proofId ? "Attach result" : "Record community proof"}</Button>
        {message && <p role="alert" className="mt-3 text-sm text-fail-ink">{message}</p>}
      </div>
    </div>
  );
}
