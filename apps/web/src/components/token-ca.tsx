"use client";
import { Check, Copy, ExternalLink } from "lucide-react";
import { useState } from "react";
import { shortAddress } from "@/lib/format";
import { useSite } from "./providers";
import { cx } from "./ui";

// The $ANTPROOF contract address, one click to copy. Renders nothing until TOKEN_ADDRESS is set on the server.
export function TokenCA({ hero = false, className }: { hero?: boolean; className?: string }) {
  const { token } = useSite();
  const [copied, setCopied] = useState(false);
  if (!token) return null;
  const copy = async () => {
    await navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  const Icon = copied ? Check : Copy;
  return (
    <div className={cx("glass-clear max-w-full items-center rounded-full p-1 whitespace-nowrap", hero ? "h-12" : "h-10", className)}>
      <span className={cx("flex h-full shrink-0 items-center rounded-full bg-lemon font-display font-extrabold tracking-tight text-[#070607]", hero ? "px-4 text-[17px]" : "px-3 text-[15px]")}>$ANTPROOF</span>
      <button type="button" onClick={copy} title={token} aria-label={copied ? "Token address copied" : "Copy the $ANTPROOF token address"} className={cx("group flex h-full min-w-0 items-center gap-2 rounded-full px-3 font-mono text-[13px] text-ink transition-colors hover:bg-ink/[0.07]", !hero && "max-xl:px-2.5 min-[1440px]:px-2.5")}>
        {/* The header chip shows the address only at 1280-1439px; elsewhere, and in the 1320px pill the bar gathers into, it keeps the ticker and the copy button. */}
        <span className={cx("text-ink-2", !hero && "max-xl:hidden min-[1440px]:hidden")}>CA</span>
        {hero ? <><span className="hidden truncate sm:inline">{token}</span><span className="sm:hidden">{shortAddress(token)}</span></> : <span className="max-xl:hidden min-[1440px]:hidden">{shortAddress(token)}</span>}
        <Icon size={15} strokeWidth={1.75} className={cx("shrink-0 transition-transform group-active:scale-90", copied ? "text-pass-ink" : "text-ink-2")} />
      </button>
      {hero && <a href={`https://robinhoodchain.blockscout.com/token/${token}`} target="_blank" rel="noreferrer" aria-label="Open $ANTPROOF in the explorer" className="grid size-10 shrink-0 place-items-center rounded-full text-ink-2 transition-colors hover:bg-ink/[0.07] hover:text-ink"><ExternalLink size={15} strokeWidth={1.75} /></a>}
      <span className="sr-only" aria-live="polite">{copied ? "Copied" : ""}</span>
    </div>
  );
}
