"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ANT_PATH, LINK_PATH, LOGO_BOX } from "@/lib/logo";
import { cx } from "./ui";

const SealScene = dynamic(() => import("./seal-scene"), { ssr: false });

export function HeroStage({ children }: { children: ReactNode }) {
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    const id = window.setTimeout(() => setLoad(true), 250);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="relative h-full min-h-[420px] overflow-hidden rounded-[28px] bg-[#d66f47]">
      <div className={cx("absolute inset-0 grid place-items-center transition-opacity duration-500", ready && "opacity-0")} style={{ backgroundImage: "radial-gradient(circle, #a94a26 2.4px, transparent 3px)", backgroundSize: "9px 9px" }} aria-hidden>
        <svg viewBox={LOGO_BOX} className="w-3/5"><path fill="#f3e9db" fillRule="evenodd" d={LINK_PATH} /><path fill="#17130f" d={ANT_PATH} /></svg>
      </div>
      {load && <SealScene onReady={onReady} />}
      {children}
    </div>
  );
}
