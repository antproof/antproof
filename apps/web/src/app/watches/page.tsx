import { SKILLS } from "@antproof/engine/skills";
import type { Metadata } from "next";
import { SignInGate } from "@/components/sign-in-gate";
import { PageHead, Wrap } from "@/components/ui";
import { WatchDesk } from "@/components/watch-desk";

export const metadata: Metadata = { title: "Watches", description: "Scheduled rechecks and signed webhooks for contracts on Robinhood Chain." };

const SAMPLE = `POST your-endpoint
x-antproof-timestamp: 1782000000
x-antproof-signature: sha256=…

{
  "event": "contract.changed",
  "chainId": 4663,
  "changes": [
    { "field": "Implementation", "before": "0x…", "after": "0x…" }
  ]
}`;

export default async function Watches({ searchParams }: { searchParams: Promise<{ chain?: string; address?: string }> }) {
  const { chain, address } = await searchParams;
  return (
    <Wrap>
      <PageHead title="Hear about it first" note="Pick a contract and an interval. When its code, owner, roles or a verdict changes, a signed webhook goes out and the change lands in the feed." />
      <SignInGate title="Start watching" fallback={<><p className="font-medium">What your endpoint receives</p><pre tabIndex={0} className="mt-3 overflow-x-auto font-mono text-[13px] leading-6 text-ink-2">{SAMPLE}</pre></>}>
        <WatchDesk skills={SKILLS.map(({ id, name }) => ({ id, name }))} preset={{ chainId: chain === "46630" ? 46630 : 4663, address: address ?? "" }} />
      </SignInGate>
    </Wrap>
  );
}
