import type { AnalysisResult } from "@antproof/engine/client";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Hash } from "@/components/address";
import { DigestVerifier } from "@/components/digest-verifier";
import { InspectionPanel } from "@/components/inspection";
import { RuleList } from "@/components/rule-list";
import { Share } from "@/components/share";
import { DigestBars, Slip } from "@/components/slip";
import { ButtonLink, Facts, Notice, TextLink, Wrap } from "@/components/ui";
import { findProof, isAttester } from "@/lib/checks";
import { chainName, count, shortAddress, when } from "@/lib/format";
import { hashInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";
import { slipData } from "@/lib/slip-data";

type Props = { params: Promise<{ id: string }> };
const load = async ({ params }: Props) => {
  const id = hashInput.safeParse((await params).id);
  return (id.success ? await findProof(id.data) : null) ?? notFound();
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const proof = await load(props);
  const name = proof.analysis?.symbol ?? proof.analysis?.name ?? shortAddress(proof.target);
  return { title: `Proof for ${name}`, description: `Recorded onchain in block ${count(proof.blockNumber)}: what was checked, by which skill version, at which block.` };
}

const REVIEW = { PENDING: "An independent run is comparing every verdict", AGREES: "An independent run reached the same verdicts", DIFFERS: "An independent run reached different verdicts", FAILED: "The independent run could not finish" } as const;

export default async function ProofPage(props: Props) {
  const proof = await load(props);
  const { deployment } = getServer();
  const official = proof.label === "OFFICIAL";
  const result = (proof.analysis?.result ?? proof.report?.result ?? null) as unknown as AnalysisResult | null;
  const name = proof.analysis?.symbol ?? proof.analysis?.name ?? result?.inspection?.token?.symbol ?? result?.inspection?.nft?.symbol ?? shortAddress(proof.target);
  const rows: [string, ReactNode][] = [
    ["Label", official ? "Official, signed by the ANTPROOF attester" : "Community, submitted by a third party"],
    ["Proof id", <Hash key="1" value={proof.id} />],
    ["Transaction", <Hash key="2" value={proof.txHash} chainId={deployment.chainId} kind="tx" />],
    ["Recorded in", <Hash key="3" value={proof.blockNumber.toString()} chainId={deployment.chainId} kind="block" />],
    ["Recorded at", when(proof.recordedAt)],
    ["Submitter", isAttester(proof.submitter) ? "ANTPROOF" : <Hash key="4" value={proof.submitter} chainId={deployment.chainId} />],
    ["Contract", <Hash key="5" value={proof.target} chainId={proof.targetChainId} />],
    ["Contract network", chainName(proof.targetChainId)],
    ["Inspected block", <Hash key="6" value={proof.inspectedBlock.toString()} chainId={proof.targetChainId} kind="block" />],
    ["Skill hash", <Hash key="7" value={proof.skillHash} />],
    ["Analyzer", proof.analyzer],
    ["Runtime hash", <Hash key="8" value={proof.runtimeHash} />],
    ["Result digest", <Hash key="9" value={proof.resultDigest} />],
  ];
  return (
    <Wrap className="pt-10 sm:pt-14">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.42fr)]">
        <div className="min-w-0">
          <span className={official ? "stamp inline-block text-accent-ink dark:mix-blend-normal" : "stamp inline-block text-ink-2 dark:mix-blend-normal"}>{official ? "Official" : "Community"}</span>
          <h1 className="mt-6 text-[clamp(44px,5vw,104px)] [overflow-wrap:anywhere]">{name} is on the record</h1>
          <p className="mt-4 max-w-[56ch] text-[17px] text-ink-2">Block {count(proof.blockNumber)} holds the digest of this result. It fixes what was checked, with which rules, and at which block.</p>
          <div className="mt-7 flex flex-wrap gap-2">{proof.analysis && <ButtonLink tone="accent" href={`/check/${proof.analysis.id}`}>Open the full check</ButtonLink>}<ButtonLink href={`/contract/${proof.targetChainId}/${proof.target}`}>Recheck and compare</ButtonLink></div>
          <div className="mt-6"><Share path={`/proof/${proof.id}`} text={`${name}: rules checked, proof recorded in block ${count(proof.blockNumber)} on Robinhood Chain.`} embed={proof.analysis ? `/embed/${proof.analysis.id}` : undefined} /></div>
        </div>
        <div className="mx-auto w-full max-w-[340px] drop-shadow-[0_14px_22px_rgb(23_19_15/0.18)]">{result && proof.analysis ? <Slip data={slipData(result, proof.resultDigest, true)} /> : <div className="slip"><p className="font-display text-2xl font-semibold">{name}</p><p className="mt-2 text-sm">Community digest</p><div className="mt-5"><DigestBars digest={proof.resultDigest} height={90} /></div></div>}</div>
      </div>
      <div className="mt-12 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="panel p-5 sm:p-6"><h2 className="mb-2 text-2xl">The onchain record</h2><Facts rows={rows} /></div>
        <div className="space-y-6">
          <DigestVerifier proofId={proof.id} digest={proof.resultDigest} checkId={proof.analysis?.id} />
          {proof.report && <div className="panel p-5 sm:p-6"><h2 className="text-2xl">Independent review</h2><p className="mt-2 text-ink-2">{REVIEW[proof.report.status]}. {proof.report.detail}</p>{proof.report.analysisId && <TextLink href={`/check/${proof.report.analysisId}`} className="mt-3">Open the independent run</TextLink>}</div>}
          {result?.inspection && <div className="panel p-5 text-sm sm:p-6"><h2 className="mb-1 text-2xl">Contract at that block</h2><InspectionPanel result={result} /></div>}
        </div>
      </div>
      <section className="mt-12"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Verdicts behind the digest</h2>{result && Array.isArray(result.rules) && result.rules.every((r) => r.evidence) ? <RuleList rules={result.rules} /> : <Notice title="Only the digest is public so far"><p>The submitter can attach the matching result, and it has to hash to the recorded digest.</p><TextLink href={`/submit?proof=${proof.id}`} className="mt-3">Attach the result</TextLink></Notice>}</section>
    </Wrap>
  );
}
