import { chains } from "@antproof/engine/client";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Hash } from "@/components/address";
import { CheckCard } from "@/components/check-card";
import { ContractActions } from "@/components/contract-actions";
import { SearchBar } from "@/components/search-bar";
import { ButtonLink, Facts, Notice, PageHead, Placeholder, SourceTag, TextLink, VerdictBar, VerdictTag, Wrap } from "@/components/ui";
import { latestBlocks, lookup, type Found } from "@/lib/explorer";
import { ago, chainName, count, shortAddress, when } from "@/lib/format";
import { latestChecks } from "@/lib/queries";

export const metadata: Metadata = { title: "Explore", description: "Look up blocks, transactions, tokens and addresses on Robinhood Chain." };

export default async function Explore({ searchParams }: { searchParams: Promise<{ q?: string; chain?: string }> }) {
  const { q = "", chain } = await searchParams;
  const chainId = chain === "46630" ? 46630 : 4663;
  const checks = q ? [] : await latestChecks(6, { chainId });
  return (
    <Wrap>
      <PageHead title="Follow it down" note="Blocks, transactions, tokens and addresses, read straight from the node. Any contract is one click from a rule check.">
        <SearchBar action="/explore" initial={q} placeholder="Block, tx hash or address"><label className="sr-only" htmlFor="explore-chain">Network</label><select id="explore-chain" name="chain" defaultValue={chainId} className="field w-[124px] text-sm"><option value={4663}>Mainnet</option><option value={46630}>Testnet</option></select></SearchBar>
      </PageHead>
      {/* The node can be slow: everything read from our database shows at once, and node reads stream in. */}
      {q ? <Suspense key={`${chainId}:${q}`} fallback={<Placeholder className="h-[560px] rounded-[40px]" />}><Lookup q={q} chainId={chainId} /></Suspense> : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
          <section><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Latest blocks</h2>
            <Suspense key={chainId} fallback={<Placeholder className="h-[520px]" />}><Blocks chainId={chainId} /></Suspense>
          </section>
          <aside className="panel halftone p-6"><h2 className="text-2xl">{chainName(chainId)}</h2><Facts rows={[["Chain id", chainId], ["Gas token", "ETH"], ["Type", "Arbitrum Orbit L2"], ["Public RPC", <span key="r" className="font-mono text-[13px]">{chains[chainId].rpcUrls.default.http[0]}</span>]]} /><div className="mt-5 flex flex-wrap gap-2"><ButtonLink small href="/network">Network report</ButtonLink><ButtonLink small href={`/explore?chain=${chainId === 4663 ? 46630 : 4663}`}>{chainId === 4663 ? "See testnet" : "See mainnet"}</ButtonLink></div></aside>
          {checks.length > 0 && <section className="lg:col-span-2"><h2 className="mt-8 mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Checked on this network</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{checks.map((c) => <CheckCard key={c.id} check={c} />)}</div></section>}
        </div>
      )}
    </Wrap>
  );
}

const linkTo = (chainId: 4663 | 46630) => (value: string) => `/explore?chain=${chainId}&q=${value}`;

// A page render should not wait on the shared client's long retry budget.
const within = <T,>(ms: number, work: Promise<T>, fallback: T) => Promise.race([work.catch(() => fallback), new Promise<T>((done) => setTimeout(() => done(fallback), ms))]);

async function Lookup({ q, chainId }: { q: string; chainId: 4663 | 46630 }) {
  return <Result found={await lookup(chainId, q)} chainId={chainId} href={linkTo(chainId)} />;
}

async function Blocks({ chainId }: { chainId: 4663 | 46630 }) {
  const blocks = await within(4000, latestBlocks(chainId, 10), []);
  const href = linkTo(chainId);
  if (blocks.length === 0) return <Notice title="The node is catching its breath"><p>Search still works. Reload to see the latest blocks.</p></Notice>;
  return <ul className="panel divide-y divide-line overflow-hidden">{blocks.map((b) => <li key={b.number}><Link href={href(b.number)} className="num grid grid-cols-2 gap-x-4 px-5 py-3.5 transition-colors hover:bg-raised/60 sm:grid-cols-4"><span className="font-medium text-accent-ink">{count(b.number)}</span><span>{b.txs === 1 ? "1 transaction" : `${b.txs} transactions`}</span><span className="hidden text-ink-2 sm:block">{b.gas ? `${count(b.gas)} gas` : "System only"}</span><span className="hidden text-right text-ink-3 sm:block">{ago(b.at)}</span></Link></li>)}</ul>;
}

const keep = (rows: ([string, ReactNode] | false)[]) => rows.filter((r): r is [string, ReactNode] => !!r);

function Result({ found, chainId, href }: { found: Found; chainId: 4663 | 46630; href: (v: string) => string }) {
  if (found.kind === "none") return <Notice title={`Not found on ${chainName(chainId)}`}><p>Enter a block number, a full transaction hash or a full address, or switch the network.</p></Notice>;
  const go = (value: string) => <Link href={href(value)} className="font-mono text-[13px] text-accent-ink underline-offset-4 hover:underline">{shortAddress(value)}</Link>;
  if (found.kind === "block") {
    const b = found.data;
    return (
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_1.6fr]">
        <div className="panel p-6"><h2 className="num mb-2 text-[32px]">Block {count(b.number)}</h2><Facts rows={keep([["Hash", <Hash key="h" value={b.hash} />], ["Time", when(b.at)], ["Transactions", count(b.total)], b.gasUsed > 0n && ["Gas used", count(b.gasUsed)], b.baseFeeGwei > 0 && ["Base fee", `${b.baseFeeGwei} gwei`]])} /></div>
        <ul className="panel divide-y divide-line">{b.txs.map((t) => <li key={t.hash} className="grid grid-cols-1 gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[1fr_1fr_1fr_auto]"><span>{go(t.hash)}</span><span className="text-ink-2">from {go(t.from)}</span><span className="text-ink-2">{t.to ? <>to {go(t.to)}</> : "creates a contract"}</span><span className="num text-right">{t.value && `${Number(t.value).toLocaleString("en-US", { maximumSignificantDigits: 5 })} ETH`}</span></li>)}</ul>
      </div>
    );
  }
  if (found.kind === "tx") {
    const t = found.data;
    return (
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="panel p-6"><div className="mb-3 flex items-center justify-between gap-4"><h2 className="text-[32px]">Transaction</h2><VerdictTag verdict={t.ok ? "PASS" : "FAIL"} /></div><Facts rows={keep([["Hash", <Hash key="h" value={t.hash} chainId={chainId} kind="tx" />], ["Block", <Link key="b" className="num text-accent-ink hover:underline" href={href(t.block)}>{count(t.block)}</Link>], ["Time", when(t.at)], ["From", go(t.from)], !!t.to && ["To", go(t.to)], !!t.created && ["Created", go(t.created)], !!t.value && ["Value", `${t.value} ETH`], !!t.method && ["Method", <span key="m" className="font-mono text-[13px]">{t.method}</span>], ["Gas used", count(t.gasUsed)], ["Fee", `${t.fee} ETH`]])} /></div>
        {t.contracts.length > 0 && <div className="panel p-6"><h2 className="text-2xl">Contracts that spoke</h2><p className="mt-1 text-ink-2">{t.events === 1 ? "1 event" : `${count(t.events)} events`} in this transaction</p><ul className="mt-3 divide-y divide-line">{t.contracts.map((c) => <li key={c} className="flex items-center justify-between gap-3 py-2.5">{go(c)}<TextLink href={`/contract/${chainId}/${c}`}>Rules</TextLink></li>)}</ul></div>}
      </div>
    );
  }
  const a = found.data;
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_1.4fr]">
      <div className="space-y-4">
        <div className="panel p-6"><h2 className="mb-2 text-[32px]">{a.token?.symbol ?? (a.codeBytes ? "Contract" : "Wallet")}</h2><Facts rows={keep([["Address", <Hash key="a" value={a.address} chainId={chainId} />], !!a.token?.name && ["Name", a.token.name], !!a.token?.supply && ["Total supply", a.token.supply], !!a.balance && ["Balance", `${a.balance} ETH`], a.codeBytes > 0 && ["Deployed code", `${count(a.codeBytes)} bytes`], a.nonce > 0 && [a.codeBytes ? "Nonce" : "Transactions sent", count(a.nonce)]])} /></div>
        {a.codeBytes > 0 && <div className="panel halftone p-6">{a.check ? <><div className="flex items-start justify-between gap-3"><h2 className="text-2xl">Rule check</h2><SourceTag status={a.check.sourceStatus} /></div><div className="my-5"><VerdictBar {...a.check} /></div><TextLink href={`/check/${a.check.id}`}>Read the evidence</TextLink></> : <><h2 className="text-2xl">Ask it the hard questions</h2><p className="mt-2 mb-4 text-ink-2">Who can mint, pause or upgrade this contract?</p><ContractActions chainId={chainId} address={a.address} skillId={a.token ? "token-core" : "control-surface"} /></>}</div>}
      </div>
      {a.events.length > 0 ? <div className="panel overflow-hidden"><div className="flex items-baseline justify-between gap-4 border-b border-line px-5 py-4"><h2 className="text-2xl">Recent events</h2><span className="num text-sm text-ink-2">{a.eventCount === 1 ? "1 event" : `${count(a.eventCount)} events`} {a.eventSpan}</span></div><ul className="divide-y divide-line">{a.events.map((e, i) => <li key={`${e.hash}-${i}`} className="grid grid-cols-1 gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[1.2fr_1fr_auto]"><span className="font-mono text-[13px] font-medium">{e.name}</span><span>{go(e.hash)}</span><Link href={href(e.block)} className="num text-right text-accent-ink underline-offset-4 hover:underline">{count(e.block)}</Link></li>)}</ul></div>
      : a.transfers.length > 0 ? <div className="panel overflow-hidden"><h2 className="border-b border-line px-5 py-4 text-2xl">Recent transfers</h2><ul className="divide-y divide-line">{a.transfers.map((t, i) => <li key={`${t.hash}-${i}`} className="grid grid-cols-1 gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[1fr_1fr_1fr_auto]"><span>{go(t.hash)}</span><span className="text-ink-2">from {go(t.from)}</span><span className="text-ink-2">to {go(t.to)}</span><span className="num text-right font-medium">{t.amount}</span></li>)}</ul></div>
        : <Notice title={a.codeBytes ? "Quiet lately" : "A plain wallet"}><p>{a.codeBytes ? a.token ? "This token moved nothing in the last 100,000 blocks." : `This contract emitted no events ${a.eventSpan}.` : "It holds no code, so there are no contract rules to check."}</p></Notice>}
    </div>
  );
}
