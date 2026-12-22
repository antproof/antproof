import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Hash } from "@/components/address";
import { ChangeTable } from "@/components/check-view";
import { ContractActions } from "@/components/contract-actions";
import { History } from "@/components/history";
import { SourceImport } from "@/components/source-import";
import { Facts, Notice, SourceTag, TextLink, VerdictBar, Wrap } from "@/components/ui";
import { chainName, count, shortAddress, when } from "@/lib/format";
import { plain } from "@/lib/http";
import { addressInput, chainInput } from "@/lib/inputs";
import { getContract, label } from "@/lib/queries";

type Props = { params: Promise<{ chainId: string; address: string }> };
const load = async ({ params }: Props) => {
  const { chainId, address } = await params;
  const [chain, target] = [chainInput.safeParse(chainId), addressInput.safeParse(address)];
  if (!chain.success || !target.success) notFound();
  return { chainId: chain.data, address: target.data, ...(await getContract(chain.data, target.data)) };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { checks, address } = await load(props);
  return { title: `${checks[0] ? label(checks[0]) : shortAddress(address)} history` };
}

export default async function ContractPage(props: Props) {
  const { chainId, address, checks, changes, proofs, imports, listing } = await load(props);
  const latest = checks[0];
  return (
    <Wrap className="pt-10 sm:pt-14">
      <header className="flex flex-wrap items-end justify-between gap-8">
        <div className="min-w-0"><p className="text-sm text-ink-3">{chainName(chainId)}</p><h1 className="mt-2 text-[clamp(44px,5vw,104px)] [overflow-wrap:anywhere]">{latest ? label(latest) : shortAddress(address)}</h1><p className="mt-2"><Hash value={address} chainId={chainId} full /></p>{listing?.status === "LISTED" && <p className="mt-3 max-w-[60ch] text-ink-2">{listing.description}</p>}</div>
        <ContractActions chainId={chainId} address={address} skillId={latest?.skillId ?? "token-core"} />
      </header>
      {latest ? (
        <>
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-[1.3fr_1fr]">
            <div className="panel p-6"><div className="flex items-start justify-between gap-4"><h2 className="text-2xl">Latest verdicts</h2><SourceTag status={latest.sourceStatus} /></div><div className="mt-6"><VerdictBar {...latest} /></div><TextLink href={`/check/${latest.id}`} className="mt-5">Read the evidence</TextLink></div>
            <div className="panel p-6"><Facts rows={[["Last inspected block", count(latest.blockNumber!)], ["Last check", when(latest.finishedAt!)], ["Checks on file", count(checks.length)], ...(proofs.length ? [["Onchain proofs", count(proofs.length)] as [string, string]] : [])]} /></div>
          </div>
          <section className="mt-12"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">Every check, in order</h2><History checks={plain(checks)} /></section>
          {changes.length > 0 && <section className="mt-12"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">What changed</h2><ChangeTable changes={changes} /></section>}
          {proofs.length > 0 && <section className="mt-12"><h2 className="mb-6 text-[clamp(32px,2.4vw,48px)] capitalize">On the record</h2><ul className="panel divide-y divide-line">{proofs.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"><TextLink href={`/proof/${p.id}`}>{p.label === "OFFICIAL" ? "Official proof" : "Community proof"}</TextLink><span className="text-ink-2">Block {count(p.blockNumber)}</span><span className="text-sm text-ink-3">{when(p.recordedAt)}</span></li>)}</ul></section>}
          <section className="mt-12"><SourceImport chainId={chainId} address={address} initial={plain(imports)} /></section>
        </>
      ) : <div className="mt-10"><Notice title="First one here"><p>Nobody has checked this contract yet. Run a check and its history starts at the current block.</p></Notice></div>}
    </Wrap>
  );
}
