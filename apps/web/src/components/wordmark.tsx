"use client";
import { usePathname } from "next/navigation";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Wrap } from "./ui";

const LETTERS = [..."ANTPROOF"];
const ALL = (1 << LETTERS.length) - 1;

// Closing wordmark on the landing page. Each letter a visitor touches takes the press; all eight drop the stamp, then the press resets.
export function Wordmark({ chain }: { chain: string }) {
  const home = usePathname() === "/";
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [stamped, setStamped] = useState(0);
  const count = LETTERS.filter((_, i) => stamped & (1 << i)).length;
  const done = stamped === ALL;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [home]);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setStamped(0), 2600);
    return () => clearTimeout(t);
  }, [done]);

  if (!home) return null;
  return (
    <Wrap>
      <div ref={ref} className="wordmark" data-seen={seen || undefined} data-done={done || undefined}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-dotted border-ink/40 pt-5 font-mono text-[12px] text-ink-3 sm:text-[13px]">
          <span aria-live="polite">{done ? "Proof kept. 8/8 stamped" : count ? `${count}/8 stamped` : "Stamp every letter"}</span>
          <span>keccak256 digest → AntProofRecorder · {chain}</span>
        </div>
        <div className="wordmark-word" aria-hidden>
          {LETTERS.map((c, i) => (
            <span key={i} data-on={stamped & (1 << i) ? "" : undefined} style={{ "--i": i } as CSSProperties} onPointerEnter={() => setStamped((m) => m | (1 << i))}>{c}</span>
          ))}
        </div>
        <span className="wordmark-stamp stamp" aria-hidden>Proof kept</span>
      </div>
    </Wrap>
  );
}
