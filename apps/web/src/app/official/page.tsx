import type { Metadata } from "next";
import { Hash } from "@/components/address";
import { ContractList } from "@/components/contract-list";
import { Facts, PageHead, Wrap } from "@/components/ui";
import { env } from "@/lib/env";
import { chainName } from "@/lib/format";
import { getServer } from "@/lib/server";

export const metadata: Metadata = { title: "Official contracts", description: "Canonical ANTPROOF contract addresses, links and write policy." };

export default function Official() {
  const { deployment } = getServer();
  const { PUBLIC_URL, TOKEN_ADDRESS } = env();
  return (
    <Wrap>
      <PageHead title="The real ANTPROOF" note="If an address is on this page, it is ours. Match every character before you sign." />
      <ContractList />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="panel p-5 sm:p-6"><h2 className="mb-2 text-2xl">Who can write what</h2><Facts rows={[["Official proof", "Anyone, with a result signed by the attester"], ["Community proof", "Anyone, always labeled community"], ["Skill versions", "Publisher role, one hash per version, forever"], ["Upgrades", `Timelock, ${deployment.timelockDelay / 3600} hour public delay`]]} /></div>
        <div className="panel p-5 sm:p-6"><h2 className="mb-2 text-2xl">Where to find us</h2><Facts rows={[["Website", new URL(PUBLIC_URL).host], ["X", <a key="x" className="text-accent-ink hover:underline" href="https://x.com/AntProofTech" target="_blank" rel="noreferrer">@AntProofTech</a>], ["Network", `${chainName(deployment.chainId)}, ${deployment.chainId}`], ...(TOKEN_ADDRESS ? [["$ANTPROOF", <Hash key="t" value={TOKEN_ADDRESS} chainId={4663} />] as [string, React.ReactNode]] : [])]} /><p className="mt-4 text-ink-2">Built independently on Robinhood Chain. We never message first, and a rule check never asks for a signature.</p></div>
      </div>
    </Wrap>
  );
}
