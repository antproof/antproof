"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { shortAddress } from "@/lib/format";
import { stamp, STAMP_EVENT, type StampDetail } from "@/lib/stamp";
import { Slip, type SlipData } from "./slip";

export type BeltSlip = { id: string; slip: SlipData };

const EVERY = 2800; // one slip per cycle
const TRAVEL = 700; // belt move, the duration-700 below
const PRESS = 260; // from stamp() to the seal's lowest point, the press curve in seal-scene
const STEPS = [{ id: "rebuild", title: "Rebuild the code" }, { id: "trace", title: "Trace the power" }, { id: "stamp", title: "Stamp the result" }];

export function StampBelt({ slips }: { slips: BeltSlip[] }) {
  // The list repeats so the slip that wraps from the left end to the right end always does it off screen.
  const ring = slips.length > 1 ? Array.from({ length: Math.ceil(9 / slips.length) * slips.length }, (_, i) => slips[i % slips.length]!) : slips;
  const size = ring.length;
  const half = Math.floor(size / 2);
  const root = useRef<HTMLDivElement>(null);
  const fresh = useRef(true);
  const [step, setStep] = useState(0);
  const [pressed, setPressed] = useState(size < 2);
  const [hold, setHold] = useState(false);
  const [seen, setSeen] = useState(false);
  const [mine, setMine] = useState<(StampDetail & { at: number; pressed: boolean }) | null>(null);
  const moving = size > 1 && seen && !hold && !mine;

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPressed(true);
      return;
    }
    let inView = false;
    const update = () => setSeen(inView && !document.hidden);
    const io = new IntersectionObserver(([entry]) => {
      inView = entry!.isIntersecting;
      update();
    });
    io.observe(root.current!);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!moving) return;
    const timers: number[] = [];
    const later = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const press = () => {
      stamp();
      later(PRESS, () => setPressed(true));
    };
    // The first slip under the seal is stamped soon after the hero shows, then the belt moves on.
    if (fresh.current) later(900, press);
    fresh.current = false;
    const cycle = window.setInterval(() => {
      setPressed(false);
      setStep((s) => s + 1);
      later(TRAVEL, press);
    }, EVERY);
    return () => {
      clearInterval(cycle);
      timers.forEach(clearTimeout);
      setPressed(true);
    };
  }, [moving]);

  // A check started from the form drops its own slip into the slot and gets stamped there.
  useEffect(() => {
    const timers: number[] = [];
    const onStamp = (event: Event) => {
      const detail = (event as CustomEvent<StampDetail | undefined>).detail;
      if (!detail) return;
      const at = Date.now();
      setMine({ ...detail, at, pressed: false });
      timers.push(window.setTimeout(() => setMine((m) => m?.at === at ? { ...m, pressed: true } : m), PRESS));
      timers.push(window.setTimeout(() => setMine((m) => (m?.at === at ? null : m)), 9000));
    };
    addEventListener(STAMP_EVENT, onStamp);
    return () => {
      removeEventListener(STAMP_EVENT, onStamp);
      timers.forEach(clearTimeout);
    };
  }, []);

  if (!size) return null;
  return (
    <div
      ref={root}
      className="relative overflow-x-clip [--pitch:252px] [--slip:228px] [mask-image:linear-gradient(90deg,transparent,#000_9%,#000_91%,transparent)] sm:[--pitch:276px] sm:[--slip:248px]"
      onPointerEnter={() => setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      {/* The belt under the slips; its stripes travel one slip per cycle. */}
      <div
        className="absolute inset-x-0 bottom-0 h-3 rounded-full bg-[#3d35c9] transition-[background-position] duration-700 ease-out"
        style={{ backgroundImage: "repeating-linear-gradient(90deg, rgb(255 255 255 / 0.22) 0 12px, transparent 12px 24px)", backgroundPositionX: `calc(${-step} * var(--pitch))` }}
        aria-hidden
      />
      {/* An invisible slip gives the belt its height. */}
      <div className="invisible mx-auto w-[var(--slip)] pb-2" aria-hidden><Slip compact data={ring[0]!.slip} /></div>
      <ul aria-label="Latest checks on the belt">
        {ring.map(({ id, slip }, i) => {
          const offset = ((((i - step) % size) + size + half) % size) - half;
          const near = Math.abs(offset) <= 1;
          const hit = offset === 0 && pressed;
          return (
            <li
              key={i}
              className="absolute top-0 left-1/2 -ml-[calc(var(--slip)/2)] w-[var(--slip)] transition-transform duration-700 ease-out"
              style={{ transform: `translateX(calc(${offset} * var(--pitch))) rotate(${offset ? (i % 2 ? 2.4 : -1.8) : 0}deg)`, transition: offset === size - 1 - half ? "none" : undefined }}
              aria-hidden={!near}
            >
              <Link href={`/check/${id}`} tabIndex={near ? 0 : -1} className="block drop-shadow-[0_14px_18px_rgb(20_14_92/0.35)] transition-transform duration-300 ease-out hover:-translate-y-3" aria-label={`Open the check of ${slip.title}`}>
                <Slip compact data={slip} stamped={offset < 0 || hit} className={hit ? "slip-hit" : ""} />
              </Link>
            </li>
          );
        })}
      </ul>
      {mine && (
        <div key={mine.at} className="slip-drop absolute top-0 left-1/2 z-10 -ml-[calc(var(--slip)/2)] w-[var(--slip)] drop-shadow-[0_14px_18px_rgb(20_14_92/0.35)]" role="status">
          <Slip compact stamped={mine.pressed} className={mine.pressed ? "slip-hit" : ""} data={{ title: shortAddress(mine.address), subtitle: `${mine.pack} on ${mine.network}`, digest: mine.address, recorded: false, mark: "Checking", rules: STEPS }} />
        </div>
      )}
    </div>
  );
}
