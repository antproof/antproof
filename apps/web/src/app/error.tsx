"use client";
import { Ant } from "@/components/logo";
import { Button, Wrap } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Wrap className="grid min-h-[65svh] content-center justify-items-start py-16"><Ant className="size-20 text-accent" /><h1 className="mt-6 text-[clamp(48px,5.4vw,112px)] capitalize">The press jammed</h1><p className="mt-4 text-[17px] text-ink-2">Something stopped this page from loading. Onchain proofs are not affected.</p><Button tone="accent" className="mt-7" onClick={reset}>Load it again</Button></Wrap>;
}
