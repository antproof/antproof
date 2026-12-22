import type { Metadata } from "next";
import Link from "next/link";
import { DOCS } from "@/lib/docs";

export const metadata: Metadata = { title: "Docs", description: "How ANTPROOF checks rules, records proofs and connects to your tools." };

export default function Docs() {
  return <><h1 className="text-[clamp(48px,4.4vw,88px)] capitalize">How the press works</h1><p className="mt-4 max-w-[60ch] text-[17px] text-ink-2">Start with a contract, learn what a verdict stands on, then wire it into your own tools.</p><div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">{DOCS.map((d) => <Link key={d.slug} href={`/docs/${d.slug}`} className="panel p-5 transition-colors hover:border-accent sm:odd:last:col-span-2"><span className="font-display text-xl font-semibold">{d.title}</span><span className="mt-1.5 block text-ink-2">{d.note}</span></Link>)}</div></>;
}
