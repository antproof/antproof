"use client";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { shortAddress } from "@/lib/format";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <button type="button" onClick={copy} aria-label={copied ? "Copied" : label} className="inline-grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-raised hover:text-ink">
      {copied ? <Check size={15} strokeWidth={1.75} className="text-pass-ink" /> : <Copy size={15} strokeWidth={1.75} />}
    </button>
  );
}

const EXPLORERS: Record<number, string> = { 4663: "https://robinhoodchain.blockscout.com", 46630: "https://explorer.testnet.chain.robinhood.com" };

export function Hash({ value, chainId, kind = "address", full = false }: { value: string; chainId?: number; kind?: "address" | "tx" | "block"; full?: boolean }) {
  return (
    <span className="inline-flex max-w-full items-center gap-0.5 font-mono text-[13px]">
      <span className={full ? "[overflow-wrap:anywhere]" : ""} title={value}>{full || kind === "block" ? value : shortAddress(value)}</span>
      <CopyButton value={value} />
      {chainId && <a href={`${EXPLORERS[chainId]}/${kind}/${value}`} target="_blank" rel="noreferrer" aria-label="Open in explorer" className="inline-grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-raised hover:text-ink"><ExternalLink size={14} strokeWidth={1.75} /></a>}
    </span>
  );
}
