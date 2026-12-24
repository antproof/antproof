import type { Metadata } from "next";
import { LineChart } from "@/components/line-chart";
import { RuleChart } from "@/components/rule-chart";
import { SourceMix } from "@/components/source-mix";
import { ButtonLink, Notice, PageHead, SectionHead, Wrap } from "@/components/ui";
import { chainName, count } from "@/lib/format";
import { getNetwork, getRuleStats, getSourceMix, getStats } from "@/lib/queries";

export const metadata: Metadata = { title: "Network report", description: "Activity on Robinhood Chain and what the rules say about its contracts." };

export default async function Network({ searchParams }: { searchParams: Promise<{ chain?: string }> }) {
  const chainId = (await searchParams).chain === "46630" ? 46630 : 4663;
  const [samples, rules, stats, sources] = await Promise.all([getNetwork(chainId), getRuleStats(chainId), getStats(chainId), getSourceMix(chainId)]);
  const points = (key: "txPerBlock" | "gasPerBlock" | "baseFeeGwei") => samples.map((s) => ({ at: s.at, block: s.block, value: s[key] }));
  return (
    <Wrap>
      <PageHead title="State of the chain" note={`Block samples from the last 24 hours on ${chainName(chainId)}${stats.contracts ? `, next to what ${stats.contracts === 1 ? "1 checked contract says" : `${count(stats.contracts)} checked contracts say`} about control` : ""}.`}><div className="flex gap-2"><ButtonLink small href="/network" tone={chainId === 4663 ? "accent" : "plain"}>Mainnet</ButtonLink><ButtonLink small href="/network?chain=46630" tone={chainId === 46630 ? "accent" : "plain"}>Testnet</ButtonLink></div></PageHead>
      {samples.length > 2 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-3"><LineChart title="Transactions per block" points={points("txPerBlock")} height={260} digits={1} /></div>
          <div className="lg:col-span-2"><LineChart title="Gas used per block" points={points("gasPerBlock")} height={200} digits={0} /></div>
          <LineChart title="Base fee, gwei" points={points("baseFeeGwei")} height={200} digits={4} />
        </div>
      ) : <Notice title="Sampling has started"><p>The first full chart appears after a few block samples.</p></Notice>}
      {sources.length > 0 && <section className="pt-20"><SectionHead title="Does the source match?" note={`Contracts on ${chainName(chainId)} grouped by what their latest recompile showed.`} /><SourceMix rows={sources} /></section>}
      {rules.length > 0 ? <section className="pt-20"><SectionHead title="Who holds the keys?" note={`The verdict of every rule across the contracts checked on ${chainName(chainId)}.`} /><RuleChart rules={rules} /></section>
        : <section className="pt-20"><Notice title={`Be the first rule check on ${chainName(chainId)}`}><p className="mb-4">Verdicts from this network land here as soon as a contract is checked.</p><ButtonLink small href={`/explore?chain=${chainId}`}>Find a contract</ButtonLink></Notice></section>}
    </Wrap>
  );
}
