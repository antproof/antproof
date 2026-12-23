import type { AnalysisResult } from "@antproof/engine/client";
import { findSkill, SKILLS } from "@antproof/engine/skills";
import { ArrowDown, FileCode2, FileJson2, Hash, RefreshCw, ScanSearch, Stamp } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, Fragment, Suspense } from "react";
import { CheckCard } from "@/components/check-card";
import { CheckForm } from "@/components/check-form";
import { ContractList } from "@/components/contract-list";
import { Feed } from "@/components/feed";
import { HeroStage } from "@/components/hero-stage";
import { Ant } from "@/components/logo";
import { McpConsole } from "@/components/mcp-console";
import { Rail } from "@/components/rail";
import { RuleChart } from "@/components/rule-chart";
import { SkillTabs } from "@/components/skill-tabs";
import { Splash } from "@/components/splash";
import { TokenCA } from "@/components/token-ca";
import { DigestBars } from "@/components/slip";
import { ButtonLink, cx, Display, Placeholder, SectionHead, Tri, VerdictTag, Wrap } from "@/components/ui";
import { count, SOURCE_LABEL } from "@/lib/format";
import { getFeed, getRuleStats, getStats, heroSlips, latestChecks } from "@/lib/queries";
import { getServer } from "@/lib/server";
import { env } from "@/lib/env";

const skills = SKILLS.map(({ id, name }) => ({ id, name }));
const packs = SKILLS.map(({ id, name, purpose, patterns, rules }) => ({ id, name, purpose, patterns, rules: rules.map((r) => r.title) }));
const dots = (color: string) => ({ backgroundImage: `radial-gradient(circle, ${color} 2.6px, transparent 3.2px)`, backgroundSize: "12px 12px" });

export default async function Home({ searchParams }: { searchParams: Promise<{ skill?: string }> }) {
  const { skill } = await searchParams;
  const { db } = getServer();
  const [stats, checks, feed, rules, slips, featured, launch] = await Promise.all([
    getStats(), latestChecks(8), getFeed(), getRuleStats(), heroSlips(6),
    db.analysis.findFirst({ where: { status: "DONE", failCount: { gt: 0 }, passCount: { gt: 0 }, symbol: { not: null } }, orderBy: [{ failCount: "desc" }, { finishedAt: "desc" }], include: { proofs: { take: 1 } } }),
    db.analysis.findFirst({ where: { status: "DONE", skillId: "pons-token", symbol: { not: null } }, orderBy: { finishedAt: "desc" }, select: { symbol: true, address: true } }),
  ]);
  const result = featured?.result as unknown as AnalysisResult | undefined;
  const proven = result?.rules.find((r) => r.verdict === "FAIL" && r.evidence.length > 1);
  const figures = [[stats.contracts, "Contracts checked"], [stats.verdicts, "Verdicts with evidence"], [stats.proofs, "Proofs onchain"], [stats.rules, "Rules in the pack"]].filter(([n]) => n) as [number, string][];

  return (
    <>
      <Splash />
      {/* Hero: a stamping machine. The seal presses the latest real checks as the belt carries them past. */}
      <div className="hero-band">
        <Wrap className="pt-6">
          <HeroStage
            slips={slips}
            top={
              <>
                <TokenCA hero className="mb-5 inline-flex" />
                <h1 className="text-[clamp(44px,11vw,72px)] capitalize lg:text-[clamp(40px,3.6vw,76px)]">Check the rules.{" "}<br className="lg:hidden" />Record the proof.</h1>
                <p className="mx-auto mt-3 max-w-[60ch] text-[17px] text-ink-2 lg:max-w-none">Drop any Robinhood Chain contract. Every rule answered with evidence, stamped onchain.</p>
              </>
            }
            bottom={<CheckForm skills={skills} defaultSkill={findSkill(skill ?? "")?.id} launch={launch?.symbol ? { symbol: launch.symbol, address: launch.address } : undefined} />}
            notes={[
              <Fragment key="belt"><p className="text-white/70">On the belt</p><p className="mt-1">The latest checks, each read at a named block. Every barcode is drawn from the keccak256 digest of its result.</p></Fragment>,
              <Fragment key="press"><p className="text-white/70">Under the press</p><p className="mt-1">Recording a proof writes the digest, the block and the skill hash to AntProofRecorder.</p></Fragment>,
            ]}
          />
        </Wrap>
      </div>

      {figures.length > 0 && (
        <Wrap className="pt-28 lg:pt-40">
          <SectionHead center title="Receipts, not vibes" action={{ href: "/proofs", label: "Browse the proof feed" }} />
          {/* One column per figure shown: zero figures are hidden, so the count changes with the data. */}
          <ul className="chain mx-auto grid max-w-[1120px] grid-cols-2 gap-3 sm:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ "--n": figures.length } as CSSProperties}>
            {figures.map(([n, name]) => <li key={name} className="flex min-h-[160px] flex-col max-sm:odd:last:col-span-2 justify-between rounded-[32px] bg-accent p-6 text-white sm:min-h-[220px] sm:p-8"><span className="text-[18px] leading-snug">{name}</span><span className="num font-display text-[clamp(40px,3.2vw,64px)] leading-none font-extrabold">{count(n)}</span></li>)}
          </ul>
        </Wrap>
      )}

      {result && featured?.digest && (
        <section className="mt-28 py-16 lg:mt-40">
          <Wrap>
            <Display className="max-w-[14ch] text-[clamp(56px,6.6vw,136px)]">Three moves, one receipt.</Display>
            <p className="mt-6 max-w-[52ch] text-[18px] text-ink-2">No wallet needed to look. The check reads public state, and the example here is the live result for {featured.symbol}.</p>
            <ol className="mt-14 space-y-4">
              {[
                { icon: FileCode2, title: "Rebuild the code", text: "The published source goes through the exact compiler it was built with. The output has to equal what is running.", tone: "bg-[#524ae9]", dot: "#5a52ec", proof: <div className="font-mono text-[15px] leading-7"><p className="text-ink-3">{(result.source.implementation ?? result.source.target).compilerVersion}</p><p className="truncate">{result.inspection.effectiveRuntimeHash}</p><p className="mt-2 font-sans font-medium text-pass-ink">{SOURCE_LABEL[result.source.status]}</p></div> },
                { icon: ScanSearch, title: "Trace the power", text: "Each rule follows internal calls and storage writes from every public function, then names who is allowed to press the button.", tone: "bg-accent", dot: "var(--accent-deep)", proof: proven && <div><VerdictTag verdict="FAIL" /><p className="mt-2 text-xl font-medium">{proven.title}</p><p className="mt-1 font-mono text-[15px] text-ink-2 [overflow-wrap:anywhere]">{proven.evidence.at(-1)!.label}</p></div> },
                { icon: Stamp, title: "Stamp the result", text: "A digest of the full result is recorded with the block, the skill hash and the analyzer version. Anyone can rebuild it and compare.", tone: "bg-[#070607]", dot: "#1c1a1c", proof: <div><DigestBars digest={featured.digest} height={64} /><p className="mt-3 truncate font-mono text-[15px] text-ink-2">{featured.digest}</p></div> },
              ].map(({ icon: Icon, title, text, tone, dot, proof }, i) => (
                <li key={title} className="grid grid-cols-1 gap-4 lg:grid-cols-[0.9fr_1.6fr] [&>*]:min-w-0">
                  <div className={cx("flex min-h-[360px] flex-col rounded-[40px] bg-surface p-8 sm:p-12 lg:min-h-[520px] dark:border dark:border-line", i % 2 === 1 && "lg:order-2")}>
                    <span className="grid size-14 place-items-center rounded-2xl bg-ink text-bg"><Icon size={24} strokeWidth={1.5} /></span>
                    <h3 className="mt-auto pt-10 text-[clamp(36px,2.8vw,56px)] leading-none capitalize">{title}</h3>
                    <p className="mt-4 max-w-[48ch] text-ink-2">{text}</p>
                    <ButtonLink href={`/check/${featured.id}`} small className="mt-8 self-start">Open this result<Tri /></ButtonLink>
                  </div>
                  <div className={cx("grid min-h-[300px] grid-cols-[minmax(0,1fr)] place-items-center rounded-[40px] p-6 sm:p-12", tone)} style={dots(dot)}>
                    <div className="w-full max-w-[560px] rotate-[-1.5deg] rounded-[28px] bg-surface p-8 shadow-2xl shadow-black/20">{proof}</div>
                  </div>
                </li>
              ))}
            </ol>
          </Wrap>
        </section>
      )}

      {checks.length > 0 && (
        <Wrap className="pt-28 lg:pt-40">
          <Rail title="Fresh off the press" note="Every card is a real contract, read at a named block. The barcode is drawn from the digest of its result.">{checks.map((c) => <CheckCard key={c.id} check={c} />)}</Rail>
        </Wrap>
      )}

      <Wrap className="pt-28 lg:pt-40">
        <SectionHead title="Happening now" note="Checks, onchain records and contract changes as they land. Open any line to see the evidence." />
        <Feed initial={feed} />
      </Wrap>

      <Wrap className="pt-28 lg:pt-40">
        <SectionHead center title="Pick your rule pack" note="Each pack is a fixed list of questions. Its hash is published onchain, so the rules cannot drift under you." />
        <SkillTabs skills={packs} />
      </Wrap>

      <Wrap className="pt-28 lg:pt-40">
        <SectionHead title="What the rules say" note="One question per rule, one verdict per contract. When the evidence runs out, the answer is unknown." action={{ href: "/skills", label: "Read every rule" }} />
        <RuleChart rules={rules} />
      </Wrap>

      <section className="mt-28 py-16 lg:mt-40">
        <Wrap>
          <SectionHead center title="The trail of a proof" note="After you press record, these four things exist, and none of them depends on this website." />
          <ol className="mx-auto grid max-w-[1480px] grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: FileJson2, title: "Result", text: "Canonical JSON with every verdict and its evidence", href: "/docs/schema", art: <p className="font-mono text-[13px] leading-5 text-ink-2 [overflow-wrap:anywhere]">{`{"analyzer":"${result?.analyzer ?? "1.0.0"}","block":{"number":"${result?.block.number ?? ""}"…`}</p> },
              { icon: Hash, title: "Digest", text: "One keccak256 hash of those exact bytes", href: "/docs/schema", art: <DigestBars digest={featured?.digest ?? SKILLS[0]!.hash} height={56} /> },
              { icon: Stamp, title: "Record", text: "Digest, block and skill hash in AntProofRecorder", href: "/official", art: <span className="stamp mt-3 ml-1 inline-block text-xl text-accent-ink dark:mix-blend-normal">Onchain</span> },
              { icon: RefreshCw, title: "Recheck", text: "Same skill, later block, side-by-side changes", href: "/docs/recheck", art: <div className="space-y-2 text-ink-3"><DigestBars digest={featured?.digest ?? SKILLS[0]!.hash} height={24} /><div className="text-accent"><DigestBars digest={SKILLS[1]!.hash} height={24} /></div></div> },
            ].map(({ icon: Icon, title, text, href, art }) => (
              <li key={title}>
                <Link href={href} className="flex h-full min-h-[340px] flex-col rounded-[40px] bg-surface p-8 transition-transform duration-300 ease-out hover:-translate-y-1 dark:border dark:border-line">
                  <span className="grid size-12 place-items-center rounded-full bg-accent text-white"><Icon size={20} strokeWidth={1.75} /></span>
                  <span className="mt-8 block h-[72px] overflow-hidden" aria-hidden>{art}</span>
                  <span className="mt-auto pt-8 font-display text-[clamp(32px,2.4vw,48px)] leading-none font-extrabold">{title}</span>
                  <span className="mt-3 text-ink-2">{text}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Wrap>
      </section>

      <Wrap className="pt-28 lg:pt-40">
        <SectionHead title="Hand it to your agent" note="The MCP server speaks to any client. Pick a tool and run it here: this is the same call your agent makes." action={{ href: "/agents", label: "Setup guide" }} />
        <McpConsole url={`${env().PUBLIC_URL}/mcp`} />
      </Wrap>

      <Wrap className="pt-28 lg:pt-40">
        <SectionHead title="The contracts behind the stamp" note="Three contracts run every onchain feature. Upgrades go through the timelock, so a change is public before it is live." action={{ href: "/official", label: "Official contracts" }} />
        <Suspense fallback={<Placeholder className="h-[520px]" />}><ContractList /></Suspense>
      </Wrap>

      <Wrap className="pt-28 lg:pt-40">
        <div className="relative mx-auto flex max-w-[1180px] flex-col items-center overflow-hidden rounded-[40px] bg-[#524ae9] px-6 py-20 text-center text-white sm:px-16 sm:py-24" style={dots("#5a52ec")}>
          <Ant className="absolute -right-12 -bottom-16 size-[160px] rotate-12 text-accent sm:size-[260px] lg:size-[320px]" />
          <Ant className="absolute -top-14 -left-12 size-[120px] -rotate-12 text-accent sm:size-[180px]" />
          <h2 className="relative max-w-[14ch] text-[clamp(44px,4.6vw,88px)] capitalize">Got a contract? Get it stamped.</h2>
          <p className="relative mt-5 max-w-[44ch] text-[18px]">One address in, every rule answered with evidence, and a digest anyone can rebuild.</p>
          <div className="relative mt-10 flex flex-wrap justify-center gap-3"><ButtonLink href="#main" tone="accent" large>Check a contract <ArrowDown size={18} className="rotate-180" /></ButtonLink><ButtonLink href="/directory" large className="text-white">Add it to the directory</ButtonLink></div>
        </div>
      </Wrap>
    </>
  );
}
