import Link from "next/link";
import { chains } from "@antproof/engine/client";
import { ANT_PATH, LINK_PATH, LOGO_BOX, X_PATH } from "@/lib/logo";
import { siteConfig } from "@/lib/site";
import { Hash } from "./address";
import { ButtonLink, Tri, Wrap } from "./ui";
import { Wordmark } from "./wordmark";

const GROUPS = [
  ["Check", [["/", "New check"], ["/proofs", "Proof feed"], ["/directory", "Directory"], ["/network", "Network report"]]],
  ["Build", [["/agents", "MCP server"], ["/docs/api", "API and SDK"], ["/workbench", "Workbench"], ["/watches", "Watches and webhooks"]]],
  ["Verify", [["/official", "Official contracts"], ["/skills", "Skill registry"], ["/docs/schema", "Proof schema"], ["/docs", "Documentation"]]],
] as const;

export function Footer() {
  const { chainId, token } = siteConfig();
  return (
    <footer className="mt-28 pt-10 lg:mt-40">
      <Wrap className="grid grid-cols-1 gap-4 pb-10 lg:grid-cols-2">
        <div className="flex min-h-[380px] flex-col rounded-[40px] bg-[#070607] p-8 text-[#f2f1ee] sm:p-12 dark:border dark:border-line">
          <div className="flex items-center gap-3"><svg viewBox={LOGO_BOX} className="h-8" aria-hidden><path fill="#d66f47" fillRule="evenodd" d={LINK_PATH} /><path fill="#f2f1ee" d={ANT_PATH} /></svg><span className="font-display text-[24px] font-extrabold text-[#d66f47]">ANTPROOF</span></div>
          <p className="mt-8 max-w-[18ch] font-display text-[clamp(32px,2.6vw,52px)] leading-none font-extrabold capitalize">AI checks the rules. The chain keeps the proof.</p>
          <p className="mt-5 text-[15px] text-[#c9c7c2]">Running on {chains[chainId].name}, chain {chainId}</p>
          <ButtonLink href="/" tone="accent" className="mt-auto self-start max-sm:mt-10">Check a contract<Tri /></ButtonLink>
        </div>
        <div className="flex flex-col gap-4">
          <a href="https://x.com/AntProofTech" target="_blank" rel="noreferrer" aria-label="ANTPROOF on X" className="grid size-24 place-items-center rounded-full bg-accent text-white transition-transform duration-300 ease-out hover:-translate-y-1"><svg viewBox="0 0 24 24" className="size-9" aria-hidden><path fill="currentColor" d={X_PATH} /></svg></a>
          <div className="panel flex flex-1 flex-col p-8 sm:p-12">
            <div className="grid grid-cols-2 gap-8 pb-10 sm:grid-cols-3">{GROUPS.map(([name, links]) => <div key={name}><p className="font-display text-[22px] font-extrabold">{name}</p><ul className="mt-4 space-y-2.5 text-ink-2">{links.map(([href, label]) => <li key={href}><Link href={href} className="transition-colors hover:text-accent-ink">{label}</Link></li>)}</ul></div>)}</div>
            {token && <div className="mt-8 text-sm"><span className="text-ink-3">$ANTPROOF</span><br /><Hash value={token} chainId={4663} full /></div>}
            <div className="mt-auto flex flex-wrap items-center justify-between gap-4 border-t border-dotted border-ink/40 pt-6 text-sm text-ink-3"><span>ANTPROOF 1.0 © 2026</span><a href="https://x.com/AntProofTech" target="_blank" rel="noreferrer" className="hover:text-ink">@AntProofTech on X</a></div>
          </div>
        </div>
      </Wrap>
      <Wordmark chain={chains[chainId].name} />
    </footer>
  );
}
