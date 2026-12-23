"use client";
import { chains } from "@antproof/engine/client";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { keccak256, stringToHex } from "viem";
import { ANT_PATH, LINK_PATH, LOGO_BOX, sealFit } from "@/lib/logo";
import { stamp } from "@/lib/stamp";
import { useSite } from "./providers";
import { DigestBars } from "./slip";

const DIGEST = keccak256(stringToHex("ANTPROOF"));
const STEPS = ["Rebuild the code", "Trace the power", "Stamp the result"];
const LETTERS = [..."ANTPROOF"];
const HOLD = 1200; // how long a boot that just finished waits for the 3D seal before closing anyway
const FLIGHT = 1100; // the panel and logo transition, delay included (globals.css)

// Every visit to the landing page opens on the stamping machine warming up. The boot runs on CSS from the first paint;
// once it has played and the 3D seal is ready, the violet panel closes onto the hero stage, the logo lands where the
// seal rests, and the seal presses. A tap, key or scroll skips straight to the close.
export function Splash() {
  const { chainId } = useSite();
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"boot" | "exit" | "land" | "done">("boot");

  useEffect(() => {
    const el = ref.current!;
    const hero = document.querySelector<HTMLElement>("[data-hero]");
    const stage = hero?.querySelector<HTMLElement>("[data-stage]");
    const root = document.documentElement;
    const timers: number[] = [];
    let gone = false;
    // Hold the page still under the splash. The gutter keeps classic scrollbars from shifting the layout.
    Object.assign(root.style, { overflow: "hidden", scrollbarGutter: "stable" });
    // The splash renders nothing once done but stays mounted, so the page is released here, not in the cleanup alone.
    const release = () => Object.assign(root.style, { overflow: "", scrollbarGutter: "" });
    const finish = () => (release(), setPhase("done"));
    // The CSS dots line up with the dot grid the 3D field draws from the stage's bottom-left corner, so the handover does not shift them.
    if (stage) {
      const s = stage.getBoundingClientRect();
      el.style.setProperty("--grid", `${s.left}px ${s.bottom}px`);
    }

    const leave = () => {
      if (gone) return;
      gone = true;
      off();
      if (!hero || !stage || matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
      const s = stage.getBoundingClientRect();
      const r = getComputedStyle(stage).borderTopLeftRadius;
      const low = s.bottom > el.clientHeight ? "0px" : r;
      const logo = el.querySelector(".splash-logo")!.getBoundingClientRect();
      // Land on the 3D seal when it is drawn, otherwise on the flat logo it replaces (centered in its box).
      const flat = hero.querySelector("[data-logo]")!.getBoundingClientRect();
      const to = stage.hasAttribute("data-ready")
        ? sealFit(hero.querySelector("[data-seal]")!.getBoundingClientRect())
        : { x: flat.left + flat.width / 2, y: flat.top + flat.height / 2, width: Math.min(flat.width, (flat.height * 975) / 640) };
      const vars = {
        "--clip": `inset(${s.top}px ${el.clientWidth - s.right}px ${Math.max(0, el.clientHeight - s.bottom)}px ${s.left}px round ${r} ${r} ${low} ${low})`,
        "--tx": `${to.x - logo.left - logo.width / 2}px`,
        "--ty": `${to.y - logo.top - logo.height / 2}px`,
        "--ts": `${to.width / logo.width}`,
        "--cx": `${to.x}px`,
        "--cy": `${to.y}px`,
        "--calm": `${to.width * 0.55}px`,
      };
      for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
      hero.dataset.arrive = "";
      setPhase("exit");
      timers.push(window.setTimeout(() => (stamp(), setPhase("land")), FLIGHT));
      timers.push(window.setTimeout(finish, FLIGHT + 450));
    };
    const off = () => {
      el.removeEventListener("pointerdown", leave);
      removeEventListener("keydown", leave);
      removeEventListener("wheel", leave);
    };
    el.addEventListener("pointerdown", leave);
    addEventListener("keydown", leave);
    addEventListener("wheel", leave, { passive: true });

    // Wait for the boot animations, then for the seal, but not past HOLD. If the page hydrated after the boot had played,
    // the visitor has waited enough: close at once and let the seal fade in on the stage. Not waited for: the splash's own
    // animation (the no-JS fallback that hides it) and the ant's idle spin.
    const boot = el.getAnimations({ subtree: true }).filter((a) => {
      const effect = a.effect as KeyframeEffect | null;
      return effect?.target !== el && effect?.getTiming().iterations !== Infinity;
    });
    const hold = boot.length ? HOLD : 0;
    Promise.all(boot.map((a) => a.finished.catch(() => undefined))).then(() => {
      const until = performance.now() + hold;
      const poll = () => {
        if (gone) return;
        if (stage?.hasAttribute("data-ready") || performance.now() > until) leave();
        else timers.push(window.setTimeout(poll, 80));
      };
      poll();
    });

    return () => {
      gone = true;
      off();
      timers.forEach(clearTimeout);
      release();
    };
  }, []);

  if (phase === "done") return null;
  return (
    <div ref={ref} className="splash fixed inset-0 z-[70] text-[#f7f6f3]" data-phase={phase} aria-hidden>
      <div className="splash-panel absolute inset-0 bg-[#524ae9]"><div className="splash-dots absolute inset-0" /></div>

      <div className="splash-fade absolute inset-x-0 top-0 flex justify-between gap-6 px-5 pt-6 font-mono text-[12px] sm:px-8 sm:text-[13px] lg:px-14">
        <span>Proof-of-rules for contracts</span>
        <span>{chains[chainId].name}</span>
      </div>

      <div className="splash-logo">
        <svg viewBox={LOGO_BOX} className="block w-full overflow-visible">
          <path className="splash-link" pathLength={1} fill="#d66f47" fillRule="evenodd" d={LINK_PATH} />
          <path className="splash-ant" fill="#070607" d={ANT_PATH} />
        </svg>
        <span className="splash-ring" />
      </div>

      <div className="absolute inset-x-0 bottom-0">
        <div className="splash-fade flex flex-wrap items-end justify-between gap-x-8 gap-y-4 px-5 pb-4 [@media(max-height:520px)]:hidden font-mono text-[12px] sm:px-8 sm:text-[13px] lg:px-14">
          <ol className="flex flex-wrap gap-x-6 gap-y-1.5">
            {STEPS.map((step, i) => <li key={step} className="splash-step" style={{ "--i": i } as CSSProperties}>{step}</li>)}
          </ol>
          <div className="w-[min(100%,280px)]">
            <div className="splash-bars"><DigestBars digest={DIGEST} height={20} /></div>
            <p className="mt-1.5">keccak256(&quot;ANTPROOF&quot;)</p>
          </div>
        </div>
        <div className="@container px-5 sm:px-8 lg:px-14">
          <div className="splash-word">{LETTERS.map((c, i) => <span key={i} style={{ "--i": i } as CSSProperties}>{c}</span>)}</div>
        </div>
      </div>
    </div>
  );
}
