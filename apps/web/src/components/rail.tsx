"use client";
import { useRef, type ReactNode } from "react";
import { Display, Tri } from "./ui";

// A row of cards that scrolls sideways, stepped by the arrow pill on the right.
export function Rail({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const step = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section>
      <div className="mb-10 flex items-end justify-between gap-6">
        <div><Display>{title}</Display>{note && <p className="mt-4 max-w-[60ch] text-[18px] text-ink-2">{note}</p>}</div>
        <div className="flex h-12 shrink-0 items-center rounded-full border border-dotted border-ink/50">
          <button type="button" onClick={() => step(-1)} aria-label="Previous" className="grid h-full w-12 place-items-center rounded-l-full transition-colors hover:bg-ink/[0.07]"><Tri className="size-3 rotate-180" /></button>
          <span className="h-6 border-l border-dotted border-ink/50" aria-hidden />
          <button type="button" onClick={() => step(1)} aria-label="Next" className="grid h-full w-12 place-items-center rounded-r-full transition-colors hover:bg-ink/[0.07]"><Tri className="size-3" /></button>
        </div>
      </div>
      <div ref={row} className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto scroll-smooth px-4 pb-2 sm:scroll-px-8 lg:scroll-px-14 [scrollbar-width:none] sm:-mx-8 sm:px-8 lg:-mx-14 lg:px-14 [&::-webkit-scrollbar]:hidden [&>*]:w-[min(88vw,440px)] [&>*]:shrink-0 [&>*]:snap-start">{children}</div>
    </section>
  );
}
