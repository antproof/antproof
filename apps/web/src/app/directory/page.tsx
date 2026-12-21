import type { Metadata } from "next";
import { DirectoryGrid } from "@/components/directory-grid";
import { ListingForm } from "@/components/listing-form";
import { SignInGate } from "@/components/sign-in-gate";
import { PageHead, SectionHead, Wrap } from "@/components/ui";
import { plain } from "@/lib/http";
import { latestChecks } from "@/lib/queries";
import { getServer } from "@/lib/server";

export const metadata: Metadata = { title: "Directory", description: "Projects on Robinhood Chain whose published source recompiles to the deployed code." };

export default async function Directory() {
  const [listings, checks] = await Promise.all([
    getServer().db.listing.findMany({ where: { status: "LISTED" }, orderBy: { createdAt: "desc" }, take: 100, include: { analysis: { select: { id: true, passCount: true, failCount: true, unknownCount: true, errorCount: true, sourceStatus: true } } } }),
    latestChecks(60),
  ]);
  const seen = new Set(listings.map((l) => `${l.chainId}:${l.address}`));
  const matched = checks.filter((c) => ["EXACT_MATCH", "VERIFIED_UPGRADEABLE"].includes(c.sourceStatus ?? "") && !seen.has(`${c.chainId}:${c.address}`) && seen.add(`${c.chainId}:${c.address}`));
  return (
    <Wrap>
      <PageHead title="Built in the open" note="Every entry has source that recompiles to the code running onchain. Submitted projects carry their own description, the rest come from checks people ran." />
      <DirectoryGrid rows={plain([...listings.map((l) => ({ ...l.analysis, id: l.id, chainId: l.chainId, address: l.address, title: l.name, category: l.category, description: l.description, website: l.website })), ...matched.map((c) => ({ ...c, title: c.symbol ?? c.name ?? "Contract", category: c.symbol ? "Token" : "Infrastructure", description: null, website: null }))])} />
      <section id="submit" className="pt-20"><SectionHead title="Add a project" note="The review is automatic: we rebuild your source and compare it with the deployed code. A match gets listed." />
        <SignInGate title="Submit from your wallet" fallback={<ol className="space-y-4">{[["Publish the source", "Blockscout or Sourcify both work"], ["Submit the address", "Name, category and one honest sentence"], ["We recompile it", "A match is listed within a minute"]].map(([t, d]) => <li key={t}><p className="font-medium">{t}</p><p className="text-ink-2">{d}</p></li>)}</ol>}><ListingForm /></SignInGate>
      </section>
    </Wrap>
  );
}
