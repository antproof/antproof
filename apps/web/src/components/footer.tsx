import Link from "next/link";
import { chains } from "@antproof/engine/client";
import { siteConfig } from "@/lib/site";
import { Hash } from "./address";
import { Logo } from "./logo";
import { Wrap } from "./ui";

const GROUPS = [
  ["Check", [["/", "New check"], ["/proofs", "Proof feed"], ["/directory", "Directory"], ["/network", "Network report"]]],
  ["Build", [["/agents", "MCP server"], ["/docs/api", "API and SDK"], ["/workbench", "Workbench"], ["/watches", "Watches and webhooks"]]],
  ["Verify", [["/official", "Official contracts"], ["/skills", "Skill registry"], ["/docs/schema", "Proof schema"], ["/docs", "Documentation"]]],
] as const;

export function Footer() {
  const { chainId, token } = siteConfig();
  return (
    <footer className="mt-24 border-t border-line">
      <Wrap className="grid grid-cols-1 gap-10 py-14 sm:grid-cols-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="sm:col-span-3 lg:col-span-1">
          <Logo className="h-9" />
          <p className="mt-4 max-w-[30ch] font-display text-xl leading-snug font-semibold">AI checks the rules. The chain keeps the proof.</p>
          <p className="mt-3 text-sm text-ink-2">Running on {chains[chainId].name}, chain {chainId}</p>
          {token && <div className="mt-4 text-sm"><span className="text-ink-3">$ANTPROOF</span><br /><Hash value={token} chainId={4663} full /></div>}
        </div>
        {GROUPS.map(([name, links]) => <div key={name}><p className="font-medium">{name}</p><ul className="mt-3 space-y-2 text-ink-2">{links.map(([href, label]) => <li key={href}><Link href={href} className="transition-colors hover:text-ink">{label}</Link></li>)}</ul></div>)}
      </Wrap>
      <Wrap className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-5 text-sm text-ink-3"><span>ANTPROOF 1.0</span><a href="https://x.com/AntProofTech" target="_blank" rel="noreferrer" className="hover:text-ink">@AntProofTech on X</a></Wrap>
    </footer>
  );
}
