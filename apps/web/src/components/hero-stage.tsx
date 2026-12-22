"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ANT_PATH, LINK_PATH, LOGO_BOX } from "@/lib/logo";
import { cx } from "./ui";

const SealScene = dynamic(() => import("./seal-scene"), { ssr: false });

export function HeroStage({ children, className }: { children: ReactNode; className?: string }) {
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const id = window.setTimeout(() => setLoad(true), 250);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className={cx("overflow-hidden rounded-[32px] bg-accent lg:rounded-[40px]", className)}>
      <div className={cx("absolute inset-0 grid place-items-center transition-opacity duration-500", ready && "opacity-0")} style={{ backgroundImage: "radial-gradient(circle, var(--accent-deep) 4.2px, transparent 5px)", backgroundSize: "16px 16px" }} aria-hidden>
        <svg viewBox={LOGO_BOX} className="w-3/5 lg:w-1/4 lg:translate-x-[64%]"><path fill="#f6f1ea" fillRule="evenodd" d={LINK_PATH} /><path fill="#070607" d={ANT_PATH} /></svg>
      </div>
      {load && <SealScene onReady={onReady} />}
      {children}
    </div>
  );
}
