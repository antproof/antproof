"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ANT_PATH, LINK_PATH, LOGO_BOX } from "@/lib/logo";
import { stamp } from "@/lib/stamp";
import { StampBelt, type BeltSlip } from "./stamp-belt";
import { cx } from "./ui";

const SealScene = dynamic(() => import("./seal-scene"), { ssr: false });
const DOTS = { backgroundImage: "radial-gradient(circle, var(--accent) 4.2px, transparent 5px)", backgroundSize: "16px 16px" };

// The stamping machine. On wide screens one violet stage fills three rows: the headline cut-out on top, the seal and the belt
// in the middle, the form cut-out at the bottom. On small screens the cut-outs stack above the stage.
export function HeroStage({ top, bottom, slips, notes }: { top: ReactNode; bottom: ReactNode; slips: BeltSlip[]; notes: [ReactNode, ReactNode] }) {
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const anchor = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const id = window.setTimeout(() => setLoad(true), 250);
    return () => clearTimeout(id);
  }, []);

  return (
    <div data-hero className="grid grid-cols-1 lg:h-[max(640px,calc(100svh-132px))] lg:grid-rows-[auto_minmax(0,1fr)_auto]">
      <div data-stage data-ready={ready || undefined} className="relative col-start-1 row-start-3 mt-10 overflow-hidden rounded-[32px] bg-violet lg:row-[1/4] lg:mt-0 lg:rounded-[40px]">
        <div className={cx("absolute inset-0 transition-opacity duration-500", ready && "opacity-0")} style={DOTS} aria-hidden />
        {load && <SealScene anchor={anchor} onReady={onReady} />}
        {notes.map((note, i) => (
          <div key={i} className={cx("absolute top-8 hidden w-[calc((100%_-_min(1180px,76%))/2_-_88px)] max-w-[260px] rounded-2xl bg-violet px-4 py-3 font-mono text-[12px] leading-[1.55] text-white min-[1840px]:block", i ? "right-8" : "left-8")}>{note}</div>
        ))}
      </div>

      <div data-cut className="relative z-10 col-start-1 row-start-1 text-center lg:w-[min(1180px,76%)] lg:justify-self-center lg:rounded-b-[40px] lg:bg-bg lg:px-12 lg:pb-6">
        {top}
        <span className="corner corner-tr top-0 right-full hidden lg:block" aria-hidden />
        <span className="corner corner-tl top-0 left-full hidden lg:block" aria-hidden />
      </div>

      <div className="relative z-10 col-start-1 row-start-3 mt-10 flex h-[560px] flex-col pb-5 lg:row-start-2 lg:mt-0 lg:h-auto lg:justify-center lg:pt-2 lg:pb-8">
        <button ref={anchor} data-seal type="button" onClick={() => stamp()} aria-label="Press the seal" className="relative grid min-h-0 flex-1 items-end justify-items-center rounded-[32px] lg:max-h-[380px]">
          <svg data-logo viewBox={LOGO_BOX} className={cx("h-[70%] max-h-[300px] max-w-[60%] transition-opacity duration-500", ready && "opacity-0")} aria-hidden><path fill="#d66f47" fillRule="evenodd" d={LINK_PATH} /><path fill="#070607" d={ANT_PATH} /></svg>
        </button>
        <StampBelt slips={slips} />
      </div>

      <div data-cut className="relative z-10 col-start-1 row-start-2 mt-2 lg:row-start-3 lg:mt-0 lg:w-[min(680px,64%)] lg:justify-self-center lg:rounded-t-[40px] lg:bg-bg lg:px-10 lg:pt-7">
        {bottom}
        <span className="corner corner-br right-full bottom-0 hidden lg:block" aria-hidden />
        <span className="corner corner-bl left-full bottom-0 hidden lg:block" aria-hidden />
      </div>
    </div>
  );
}
