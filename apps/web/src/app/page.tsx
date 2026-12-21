import type { AnalysisResult } from "@antproof/engine/client";
import { findSkill, SKILLS } from "@antproof/engine/skills";
import { ArrowDown, FileCode2, ScanSearch, Stamp } from "lucide-react";
import Link from "next/link";
import { CheckCard } from "@/components/check-card";
import { CheckForm } from "@/components/check-form";
import { ContractList } from "@/components/contract-list";
import { Feed } from "@/components/feed";
import { HeroStage } from "@/components/hero-stage";
import { Ant } from "@/components/logo";
import { McpConsole } from "@/components/mcp-console";
import { RuleChart } from "@/components/rule-chart";
import { DigestBars, Slip } from "@/components/slip";
import { ButtonLink, SectionHead, VerdictTag, Wrap } from "@/components/ui";
import { count, SOURCE_LABEL } from "@/lib/format";
import { getFeed, getRuleStats, getStats, latestChecks } from "@/lib/queries";
import { getServer } from "@/lib/server";
import { slipData } from "@/lib/slip-data";
import { env } from "@/lib/env";

const skills = SKILLS.map(({ id, name }) => ({ id, name }));

export default async function Home({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  const { skill } = await searchParams;
  const { db } = getServer();
  const [stats, checks, feed, rules, featured, launch] = await Promise.all([
    getStats(), latestChecks(6), getFeed(), getRuleStats(),
    db.analysis.findFirst({ where: { status: "DONE", failCount: { gt: 0 }, passCount: { gt: 0 }, symbol: { not: null } }, orderBy: [{ failCount: "desc" }, { finishedAt: "desc" }], include: { proofs: { take: 1 } } }),
    db.analysis.findFirst({ where: { status: "DONE", skillId: "pons-token", symbol: { not: null } }, orderBy: { finishedAt: "desc" }, select: { symbol: true, address: true } }),
  ]);
  const result = featured?.result as unknown as AnalysisResult | undefined;
  const proven = result?.rules.find((r) => r.verdict === "FAIL" && r.evidence.length > 1);
  const figures = [[stats.contracts, "contracts checked"], [stats.verdicts, "verdicts with evidence"], [stats.proofs, "proofs onchain"], [stats.rules, "rules in the pack"]].filter(([n]) => n) as [number, string][];

  return (
    <>
      <Wrap className="grid grid-cols-1 gap-8 pt-6 lg:min-h-[calc(100svh-120px)] lg:grid-cols-[1.02fr_1fr] lg:gap-10">
        <div className="flex flex-col justify-center py-4 lg:py-10">
          <h1 className="text-[42px] sm:text-[72px] xl:text-[74px]">Check the rules.<br />Record the proof.</h1>
          <p className="mt-6 max-w-[46ch] text-lg text-ink-2">Paste any contract on Robinhood Chain. ANTPROOF recompiles its source, traces who can mint, pause or upgrade it, and puts the answer onchain.</p>
          <div className="mt-8"><CheckForm skills={skills} defaultSkill={findSkill(skill ?? "")?.id} launch={launch?.symbol ? { symbol: launch.symbol, address: launch.address } : undefined} /></div>
          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:gap-10">{figures.map(([n, name]) => <div key={name} className="flex flex-col-reverse"><dt className="text-sm text-ink-2">{name}</dt><dd className="num font-display text-[32px] leading-tight font-semibold">{count(n)}</dd></div>)}</dl>
        </div>
        <div className="relative min-h-[640px] lg:min-h-0">
          <HeroStage>
            {result && featured?.digest && (
              <Link href={`/check/${featured.id}`} className="absolute right-4 bottom-[-14px] w-[min(310px,calc(100%-32px))] transition-transform duration-300 ease-out hover:-translate-y-3 sm:right-8" aria-label={`Open the check of ${featured.symbol}`}>
                <Slip data={slipData(result, featured.digest, featured.proofs.length > 0, 4)} />
              </Link>
            )}
          </HeroStage>
        </div>
      </Wrap>

      <Wrap className="pt-24">
        <SectionHead title="Fresh off the press" note="Every card is a real contract, read at a named block. The barcode is drawn from the digest of its result." action={{ href: "/proofs", label: "All proofs" }} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{checks.map((c, i) => <div key={c.id} className={i > 2 ? "hidden grid-cols-1 sm:grid" : "grid grid-cols-1"}><CheckCard check={c} /></div>)}</div>
      </Wrap>

      <Wrap className="pt-24">
        <SectionHead title="Happening now" note="Checks, onchain records and contract changes as they land. Open any line to see the evidence." />
        <Feed initial={feed} />
      </Wrap>

      {result && featured?.digest && (
        <Wrap className="grid grid-cols-1 gap-10 pt-24 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h2 className="text-[40px] sm:text-[60px]">Three moves,<br />one receipt.</h2>
            <p className="mt-5 max-w-[42ch] text-[17px] text-ink-2">No wallet needed to look. The check reads public state, and the example here is the live result for {featured.symbol}.</p>
            <ButtonLink href={`/check/${featured.id}`} className="mt-6">Open this result</ButtonLink>
          </div>
          <ol className="panel divide-y divide-line overflow-hidden">
            {[
              { icon: FileCode2, title: "Rebuild the code", text: "The published source goes through the exact compiler it was built with. The output has to equal what is running.", proof: <div className="font-mono text-[13px] leading-6"><p className="text-ink-3">{(result.source.implementation ?? result.source.target).compilerVersion}</p><p className="truncate">{result.inspection.effectiveRuntimeHash}</p><p className="mt-1 font-sans font-medium text-pass-ink">{SOURCE_LABEL[result.source.status]}</p></div> },
              { icon: ScanSearch, title: "Trace the power", text: "Each rule follows internal calls and storage writes from every public function, then names who is allowed to press the button.", proof: proven && <div className="text-[13px]"><VerdictTag verdict="FAIL" /><p className="mt-1.5 font-medium">{proven.title}</p><p className="mt-1 font-mono text-ink-2 [overflow-wrap:anywhere]">{proven.evidence.at(-1)!.label}</p></div> },
              { icon: Stamp, title: "Stamp the result", text: "A digest of the full result is recorded with the block, the skill hash and the analyzer version. Anyone can rebuild it and compare.", proof: <div><DigestBars digest={featured.digest} height={44} /><p className="mt-2 truncate font-mono text-[13px] text-ink-2">{featured.digest}</p></div> },
            ].map(({ icon: Icon, title, text, proof }) => (
              <li key={title} className="grid grid-cols-1 sm:grid-cols-2 [&>*]:min-w-0">
                <div className="halftone grid min-h-[172px] grid-cols-[minmax(0,1fr)] content-center bg-raised/50 p-6"><div className="min-w-0 rounded-xl border border-line bg-surface p-4">{proof}</div></div>
                <div className="p-6 sm:self-center"><Icon size={22} strokeWidth={1.5} className="text-accent-ink" /><h3 className="mt-3 text-2xl">{title}</h3><p className="mt-2 text-ink-2">{text}</p></div>
              </li>
            ))}
          </ol>
        </Wrap>
      )}

      <Wrap className="pt-24">
        <SectionHead title="What the rules say" note="One question per rule, one verdict per contract. When the evidence runs out, the answer is unknown." action={{ href: "/skills", label: "Read every rule" }} />
        <RuleChart rules={rules} />
      </Wrap>

      <Wrap className="pt-24">
        <SectionHead title="The trail of a proof" note="After you press record, these four things exist, and none of them depends on this website." />
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {[
            { title: "Result", text: "Canonical JSON with every verdict and its evidence", href: "/docs/schema", art: <p className="font-mono text-[13px] leading-5 text-ink-2 [overflow-wrap:anywhere]">{`{"analyzer":"${result?.analyzer ?? "1.0.0"}","block":{"number":"${result?.block.number ?? ""}"…`}</p> },
            { title: "Digest", text: "One keccak256 hash of those exact bytes", href: "/docs/schema", art: <DigestBars digest={featured?.digest ?? SKILLS[0]!.hash} height={56} /> },
            { title: "Record", text: "Digest, block and skill hash in AntProofRecorder", href: "/official", art: <span className="stamp mt-3 ml-1 inline-block text-xl text-accent-ink dark:mix-blend-normal">Onchain</span> },
            { title: "Recheck", text: "Same skill, later block, side-by-side changes", href: "/docs/recheck", art: <div className="space-y-2 text-ink-3"><DigestBars digest={featured?.digest ?? SKILLS[0]!.hash} height={24} /><div className="text-accent"><DigestBars digest={SKILLS[1]!.hash} height={24} /></div></div> },
          ].map(({ title, text, href, art }) => (
            <li key={title}><Link href={href} className="panel flex h-full flex-col p-5 transition-colors hover:border-accent"><span className="block h-[72px] overflow-hidden" aria-hidden>{art}</span><span className="mt-5 font-display text-2xl font-semibold">{title}</span><span className="mt-1.5 text-ink-2">{text}</span></Link></li>
          ))}
        </ol>
      </Wrap>

      <Wrap className="pt-24">
        <SectionHead title="Hand it to your agent" note="The MCP server speaks to any client. Pick a tool and run it here: this is the same call your agent makes." action={{ href: "/agents", label: "Setup guide" }} />
        <McpConsole url={`${env().PUBLIC_URL}/mcp`} />
      </Wrap>

      <Wrap className="pt-24">
        <SectionHead title="The contracts behind the stamp" note="Three contracts run every onchain feature. Upgrades go through the timelock, so a change is public before it is live." action={{ href: "/official", label: "Official contracts" }} />
        <ContractList />
      </Wrap>

      <Wrap className="pt-24">
        <div className="relative overflow-hidden rounded-[28px] bg-[#d66f47] px-6 py-14 text-[#17130f] sm:px-14 sm:py-20" style={{ backgroundImage: "radial-gradient(circle, #c05a32 2.2px, transparent 2.9px)", backgroundSize: "9px 9px" }}>
          <Ant className="absolute -right-10 -bottom-16 size-[150px] rotate-12 text-[#17130f] sm:-right-8 sm:size-[230px] lg:right-10 lg:size-[330px] xl:size-[440px]" />
          <h2 className="relative max-w-[12ch] text-[44px] sm:text-[76px]">Got a contract? Get it stamped.</h2>
          <div className="relative mt-8 flex flex-wrap gap-3"><ButtonLink href="#main">Check a contract <ArrowDown size={16} className="rotate-180" /></ButtonLink><ButtonLink href="/directory">Add it to the directory</ButtonLink></div>
        </div>
      </Wrap>
    </>
  );
}
