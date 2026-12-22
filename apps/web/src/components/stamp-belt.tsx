"use client";
import type { Verdict } from "@antproof/engine/client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { shortAddress, VERDICT_LABEL } from "@/lib/format";
import { stamp, STAMP_EVENT, type StampDetail } from "@/lib/stamp";
import { Ant } from "./logo";
import { DigestBars } from "./slip";
import { cx } from "./ui";

export type BeltSlip = { id: string; title: string; block: string; digest: string; recorded: boolean; tally: [Verdict, number][] };

const EVERY = 2800; // one ticket per cycle
const TRAVEL = 700; // belt move, the duration-700 below
const PRESS = 260; // from stamp() to the seal's lowest point, the press curve in seal-scene
const CHIP: Record<Verdict, string> = { FAIL: "bg-[#a82c17]/10 text-[#a82c17]", PASS: "bg-[#146350]/10 text-[#146350]", UNKNOWN: "bg-[#4a4845]/10 text-[#4a4845]", ERROR: "bg-[#4a4845]/10 text-[#4a4845]", NOT_APPLICABLE: "bg-[#4a4845]/10 text-[#4a4845]" };

// A short paper ticket: what was checked, how the rules came out, and the digest barcode the stamp lands on.
function Ticket({ title, line, chips, digest, mark, stamped, hit, dim }: { title: string; line: string; chips: [string, string][]; digest: string; mark: string; stamped: boolean; hit?: boolean; dim?: boolean }) {
  return (
    <div className={cx("slip slip-compact relative", hit && "slip-hit")} data-stamped={stamped}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 truncate font-display text-[22px] leading-none font-semibold">{title}</p>
        <Ant className="size-5 shrink-0 text-[#d66f47]" />
      </div>
      <p className="mt-1.5 truncate font-mono text-xs text-[#5c5955]">{line}</p>
      <div className="mt-3 flex min-h-[50px] flex-wrap content-start gap-1.5">{chips.map(([label, tone]) => <span key={label} className={cx("rounded-full px-2.5 py-0.5 font-mono text-[12px] font-medium", tone)}>{label}</span>)}</div>
      <div className="mt-3 flex border-t border-dashed border-[#17130f]/25 pt-3"><DigestBars digest={digest} height={22} /></div>
      <span className="stamp stamp-mark absolute right-4 bottom-7 text-sm text-[#a83400]">{mark}</span>
      {/* Tickets beside the slot sit under a violet veil, solid paper so the halftone never shows through. */}
      <span className={cx("pointer-events-none absolute inset-0 bg-[#524ae9]/55 transition-opacity duration-700", !dim && "opacity-0")} aria-hidden />
    </div>
  );
}

const ticketOf = (s: BeltSlip, stamped: boolean, hit?: boolean, dim?: boolean) => (
  <Ticket title={s.title} line={`Block ${s.block}`} chips={s.tally.map(([v, n]) => [`${n} ${VERDICT_LABEL[v]}`, CHIP[v]])} digest={s.digest} mark={s.recorded ? "Onchain" : "Checked"} stamped={stamped} hit={hit} dim={dim} />
);

export function StampBelt({ slips }: { slips: BeltSlip[] }) {
  // The list repeats so every move has a hidden ticket on each side to slide in from and out to.
  const ring = slips.length > 1 ? Array.from({ length: Math.ceil(6 / slips.length) * slips.length }, (_, i) => slips[i % slips.length]!) : slips;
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
    // The first ticket under the seal is stamped soon after the hero shows, then the belt moves on.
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

  // A check started from the form drops its own ticket into the slot and gets stamped there.
  useEffect(() => {
    const timers: number[] = [];
    const onStamp = (event: Event) => {
      const detail = (event as CustomEvent<StampDetail | undefined>).detail;
      if (!detail) return;
      const at = Date.now();
      setMine({ ...detail, at, pressed: false });
      timers.push(window.setTimeout(() => setMine((m) => (m?.at === at ? { ...m, pressed: true } : m)), PRESS));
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
      className="relative overflow-x-clip [--pitch:208px] [--slip:220px] sm:[--pitch:256px] sm:[--slip:236px]"
      onPointerEnter={() => setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      {/* The bed the tickets ride on. */}
      <div className="absolute inset-x-[14%] bottom-0 h-px bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.5),transparent)]" aria-hidden />
      {/* An invisible ticket gives the belt its height. */}
      <div className="invisible mx-auto w-[var(--slip)] pb-4" aria-hidden>{ticketOf(ring[0]!, true)}</div>
      <ul aria-label="Latest checks on the belt">
        {ring.map((s, i) => {
          const offset = ((((i - step) % size) + size + half) % size) - half;
          const shown = Math.abs(offset) <= 1;
          const hit = offset === 0 && pressed;
          return (
            <li
              key={i}
              className={cx("absolute top-0 left-1/2 -ml-[calc(var(--slip)/2)] w-[var(--slip)] origin-bottom transition-[transform,opacity] duration-700 ease-out", !shown && "pointer-events-none")}
              style={{ transform: `translateX(calc(${offset} * var(--pitch))) scale(${offset ? 0.84 : 1})`, opacity: shown ? 1 : 0, transition: offset === size - 1 - half ? "none" : undefined }}
              aria-hidden={!shown}
            >
              <Link href={`/check/${s.id}`} tabIndex={shown ? 0 : -1} className="block drop-shadow-[0_16px_22px_rgb(20_14_92/0.3)] transition-transform duration-300 ease-out hover:-translate-y-2" aria-label={`Open the check of ${s.title}`}>
                {ticketOf(s, offset < 0 || hit, hit, offset !== 0)}
              </Link>
            </li>
          );
        })}
      </ul>
      {mine && (
        <div key={mine.at} className="slip-drop absolute top-0 left-1/2 z-10 -ml-[calc(var(--slip)/2)] w-[var(--slip)] drop-shadow-[0_16px_22px_rgb(20_14_92/0.3)]" role="status">
          <Ticket title={shortAddress(mine.address)} line={`${mine.pack} on ${mine.network}`} chips={[["Queued", CHIP.UNKNOWN]]} digest={mine.address} mark="Checking" stamped={mine.pressed} hit={mine.pressed} />
        </div>
      )}
    </div>
  );
}
