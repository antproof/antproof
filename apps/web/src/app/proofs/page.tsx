import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckCard } from "@/components/check-card";
import { Feed } from "@/components/feed";
import { SearchBar } from "@/components/search-bar";
import { DigestBars } from "@/components/slip";
import { Notice, PageHead, TextLink, Wrap } from "@/components/ui";
import { findProof } from "@/lib/checks";
import { count, shortAddress, when } from "@/lib/format";
import { addressInput, hashInput } from "@/lib/inputs";
import { getFeed, latestChecks } from "@/lib/queries";
import { getServer } from "@/lib/server";

export const metadata: Metadata = { title: "Proof feed", description: "Live rule checks, onchain proofs and contract changes on Robinhood Chain." };

export default async function Proofs({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q?.trim() ?? "";
  const [hash, address] = [hashInput.safeParse(q), addressInput.safeParse(q)];
  if (hash.success) {
    const proof = await findProof(hash.data);
    if (proof) redirect(`/proof/${proof.id}`);
  }
  const { db } = getServer();
  if (address.success) {
    const found = await db.analysis.findFirst({ where: { address: address.data, status: "DONE" }, orderBy: { finishedAt: "desc" }, select: { chainId: true } });
    if (found) redirect(`/contract/${found.chainId}/${address.data}`);
  }
  const text = q && !hash.success && !address.success;
  const [feed, proofs, checks] = await Promise.all([
    getFeed(30),
    db.proof.findMany({ orderBy: { recordedAt: "desc" }, take: 6, include: { analysis: { select: { symbol: true, name: true } } } }),
    text ? db.analysis.findMany({ where: { status: "DONE", OR: [{ symbol: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }] }, orderBy: { finishedAt: "desc" }, distinct: ["chainId", "address"], take: 24 }) : latestChecks(12),
  ]);
  return (
    <Wrap>
      <PageHead title="The proof feed" note="Search by token, contract address, proof id or transaction hash."><SearchBar action="/proofs" initial={q} placeholder="Token, address, proof id or tx hash" /></PageHead>
      {q && (!text || checks.length === 0) && <div className="mb-8"><Notice title="No match on file yet"><p>Paste a contract address on the home page and it lands here in a few seconds.</p><TextLink href="/" className="mt-3">Check a contract</TextLink></Notice></div>}
      {!q && proofs.length > 0 && (
        <section className="mb-14"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">On the record</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{proofs.map((p) => <a key={p.id} href={`/proof/${p.id}`} className="slip block transition-transform duration-200 hover:-translate-y-1"><span className="flex items-start justify-between gap-3"><span className="truncate font-display text-2xl leading-tight font-semibold">{p.analysis?.symbol ?? p.analysis?.name ?? shortAddress(p.target)}</span><span className="stamp shrink-0 text-xs text-[#a83400]">{p.label === "OFFICIAL" ? "Official" : "Community"}</span></span><span className="mt-2 block font-mono text-xs text-[#4a4845]">Block {count(p.blockNumber)}<br />{when(p.recordedAt)}</span><span className="mt-4 block"><DigestBars digest={p.resultDigest} height={30} /></span></a>)}</div>
        </section>
      )}
      <section>{!q && <h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Latest checks</h2>}<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{checks.map((c) => <CheckCard key={c.id} check={c} />)}</div></section>
      {!q && <section className="mt-14"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Everything, as it lands</h2><Feed initial={feed} rows={24} /></section>}
    </Wrap>
  );
}
