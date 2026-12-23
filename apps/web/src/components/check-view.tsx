"use client";
import type { AnalysisResult } from "@antproof/engine/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { RotateCw, Stamp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, post } from "@/lib/client-api";
import { chainName, shortAddress } from "@/lib/format";
import { slipData } from "@/lib/slip-data";
import { Hash } from "./address";
import { InspectionPanel, SourcePanel } from "./inspection";
import { Ant } from "./logo";
import { RuleList } from "./rule-list";
import { Share } from "./share";
import { Slip } from "./slip";
import { Button, ButtonLink, cx, SourceTag, TextLink, VerdictBar, Wrap } from "./ui";
import { STAGE_LABEL, useRecord } from "./use-record";

export type CheckPayload = {
  id: string; chainId: number; address: string; skillId: string; status: "QUEUED" | "RUNNING" | "DONE" | "FAILED"; step: string; error: string | null; digest: string | null;
  passCount: number; failCount: number; unknownCount: number; errorCount: number; result: AnalysisResult | null;
  proofs: { id: string; label: "OFFICIAL" | "COMMUNITY"; txHash: string }[]; changes: { id: string; field: string; before: string; after: string }[];
};

const STEPS = [["queued", "In line"], ["inspect", "Reading code, owner and roles"], ["source", "Recompiling the source"], ["rules", "Tracing every public function"], ["done", "Printing the result"]] as const;

export function CheckView({ initial, sourceNote }: { initial: CheckPayload; sourceNote?: string }) {
  const { data: check } = useQuery({
    queryKey: ["check", initial.id], queryFn: () => api<CheckPayload>(`/api/v1/checks/${initial.id}`), initialData: initial,
    refetchInterval: (q) => (["DONE", "FAILED"].includes(q.state.data?.status ?? "") ? false : 900),
  });
  const router = useRouter();
  const record = useRecord();
  const recheck = useMutation({ mutationFn: () => post<{ id: string }>("/api/v1/checks?from=web", { chainId: check.chainId, address: check.address, skill: check.skillId }), onSuccess: ({ id }) => router.push(`/check/${id}`) });

  if (!check.result || !check.digest) return <Progress check={check} retry={() => recheck.mutate()} retrying={recheck.isPending} />;
  const { result } = check;
  const name = result.inspection.token?.symbol ?? result.inspection.nft?.symbol ?? (result.source.implementation ?? result.source.target).contractName ?? shortAddress(check.address);
  const proof = check.proofs.find((p) => p.label === "OFFICIAL");
  const share = [[check.passCount, "pass"], [check.failCount, "fail"], [check.unknownCount, "unknown"]].filter(([n]) => n).map(([n, v]) => `${n} ${v}`).join(", ");

  const fails = result.rules.filter((r) => r.verdict === "FAIL");
  const lead = fails.length ? fails.slice(0, 2).map((r) => r.summary).join(" ") : check.unknownCount ? "No rule failed. Some questions need more evidence than this contract gives." : "Every rule that applies to this contract passed at the inspected block.";

  return (
    <Wrap className="pt-10 sm:pt-14">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.42fr)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3"><SourceTag status={result.source.status} /><span className="text-sm text-ink-3">{chainName(check.chainId)}</span></div>
          <h1 className="mt-4 text-[clamp(44px,5vw,104px)] [overflow-wrap:anywhere]">{name}</h1>
          <p className="mt-2 text-ink-2">{result.inspection.token?.name ?? result.inspection.nft?.name} <Hash value={check.address} chainId={check.chainId} /></p>
          <p className="mt-5 max-w-[56ch] text-[17px] text-ink-2 [overflow-wrap:anywhere]">{lead}</p>
          <div className="mt-6 max-w-[520px]"><VerdictBar {...check} /></div>
          <div className="mt-7 flex flex-wrap items-center gap-2">
            {proof ? <ButtonLink tone="accent" href={`/proof/${proof.id}`}><Stamp size={17} strokeWidth={1.75} />Open onchain proof</ButtonLink>
              : <Button tone="accent" disabled={record.busy} onClick={async () => { const id = await record.recordOfficial(check.id); if (id) router.push(`/proof/${id}`); }}>{record.busy ? <Ant spin /> : <Stamp size={17} strokeWidth={1.75} />}{STAGE_LABEL[record.stage]}</Button>}
            <Button onClick={() => recheck.mutate()} disabled={recheck.isPending}><RotateCw size={16} strokeWidth={1.75} className={cx(recheck.isPending && "animate-spin")} />Check again</Button>
            <TextLink href={`/contract/${check.chainId}/${check.address}`} className="ml-2">Full history</TextLink>
          </div>
          {(record.error ?? recheck.error?.message) && <p role="alert" className="mt-3 text-sm text-fail-ink">{record.error ?? recheck.error?.message}</p>}
        </div>
        <motion.div initial={{ opacity: 0, y: -28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="mx-auto w-full max-w-[340px] drop-shadow-[0_14px_22px_rgb(23_19_15/0.18)]"><Slip data={slipData(result, check.digest, !!proof)} /></motion.div>
      </div>

      {check.changes.length > 0 && <section className="mt-12"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Changed since the last check</h2><ChangeTable changes={check.changes} /></section>}

      <div className="mt-12 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.42fr)]">
        <section className="min-w-0"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Rule by rule</h2><RuleList rules={result.rules} /></section>
        <aside className="space-y-4 lg:pt-[52px]">
          <div className="panel p-5 text-sm"><h3 className="mb-1 text-lg">What is deployed</h3><InspectionPanel result={result} /></div>
          <div className="panel p-5"><SourcePanel report={result.source.target} title={result.source.implementation ? "Proxy source" : "Source"} />{sourceNote && <p className="mt-3 text-sm text-ink-2">{sourceNote}</p>}</div>
          {result.source.implementation && <div className="panel p-5"><SourcePanel report={result.source.implementation} title="Implementation source" /></div>}
        </aside>
      </div>

      <section className="panel mt-6 grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="min-w-0"><h2 className="text-2xl">Result digest</h2><p className="mt-2 text-ink-2">Hash the raw result with keccak256 and you get this value. Skill {result.skill.id}@{result.skill.version}, analyzer {result.analyzer}.</p><div className="mt-3"><Hash value={check.digest} full /></div><a href={`/api/v1/checks/${check.id}/result`} target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium text-accent-ink underline-offset-4 hover:underline">Raw result JSON</a></div>
        <div className="lg:justify-self-end"><h2 className="mb-3 text-2xl">Pass it on</h2><Share path={proof ? `/proof/${proof.id}` : `/check/${check.id}`} text={`I checked the rules of $${name} on Robinhood Chain: ${share}. Evidence for every line:`} embed={`/embed/${check.id}`} /></div>
      </section>
    </Wrap>
  );
}

export const ChangeTable = ({ changes }: { changes: { id?: string; field: string; before: string; after: string }[] }) => (
  <ul className="panel divide-y divide-line overflow-hidden">
    <li className="hidden gap-4 px-5 py-2.5 text-sm text-ink-3 sm:grid sm:grid-cols-[200px_1fr_1fr]"><span>Field</span><span>Before</span><span>After</span></li>
    {changes.map((c) => <li key={c.id ?? c.field} className="grid grid-cols-1 gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[200px_1fr_1fr]"><span className="font-medium">{c.field}</span><span className="font-mono text-[13px] text-ink-3 [overflow-wrap:anywhere]"><span className="sm:hidden">Before </span>{c.before}</span><span className="font-mono text-[13px] [overflow-wrap:anywhere]"><span className="sm:hidden">After </span>{c.after}</span></li>)}
  </ul>
);

function Progress({ check, retry, retrying }: { check: CheckPayload; retry: () => void; retrying: boolean }) {
  const failed = check.status === "FAILED";
  const at = Math.max(0, STEPS.findIndex(([key]) => key === check.step));
  return (
    <Wrap className="grid grid-cols-1 min-h-[70svh] items-center gap-12 py-14 lg:grid-cols-2">
      <div aria-live="polite">
        <Ant className="size-24 text-accent" spin={!failed} />
        <h1 className="mt-8 text-[clamp(44px,4.4vw,88px)] capitalize">{failed ? "This one did not print" : "Checking the rules"}</h1>
        <p className="mt-4 max-w-[48ch] text-[17px] text-ink-2">{failed ? check.error : `Everything is read at one block, so the answer is reproducible. Most checks take 3 to 20 seconds.`}</p>
        <p className="mt-4"><Hash value={check.address} chainId={check.chainId} full /></p>
        {failed && <div className="mt-6 flex gap-2"><Button tone="accent" onClick={retry} disabled={retrying}>Try again</Button><ButtonLink href="/">Use another address</ButtonLink></div>}
      </div>
      {!failed && <ol className="panel halftone p-6 sm:p-8">{STEPS.map(([key, name], i) => <li key={key} className={cx("flex items-center gap-4 py-3 text-lg transition-colors", i < at ? "text-ink" : i === at ? "font-medium text-ink" : "text-ink-3")}><span className={cx("grid size-8 place-items-center rounded-lg", i <= at ? "bg-accent text-white" : "bg-raised")}><Ant className="size-4" spin={i === at} /></span>{name}</li>)}</ol>}
    </Wrap>
  );
}
