"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, Moon, Sun, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState, type MouseEvent } from "react";
import { X_PATH } from "@/lib/logo";
import { Logo } from "./logo";
import { NavProgress } from "./nav-progress";
import { TokenCA } from "./token-ca";
import { useSite, useTheme } from "./providers";
import { Button, cx } from "./ui";
import { WalletButton } from "./wallet";

const LINKS = [["/proofs", "Proofs"], ["/skills", "Skills"], ["/agents", "Agents"], ["/workbench", "Workbench"], ["/explore", "Explore"], ["/directory", "Directory"], ["/watches", "Watches"], ["/docs", "Docs"]] as const;

export function Header() {
  const path = usePathname();
  const { theme, toggle } = useTheme();
  const { token } = useSite();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // The link the user just clicked lights up before the server answers.
  const [going, setGoing] = useState<string | null>(null);
  useEffect(() => {
    setOpen(false);
    setGoing(null);
  }, [path]);
  useEffect(() => {
    // Two thresholds, so a scroll that rests near one edge does not flip the bar back and forth.
    const read = () => setScrolled((was) => (was ? window.scrollY > 8 : window.scrollY > 40));
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, []);
  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  const lit = (href: string) => (going ? going === href : active(href));
  const go = (href: string) => (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    setGoing(href);
    setOpen(false);
  };

  return (
    <header className="@container pointer-events-none sticky top-0 z-40 px-3 pt-6 sm:px-8 lg:px-14">
      <NavProgress />
      {/* At the top the bar spans the page; once scrolled it gathers into a floating glass pill (see .bar in globals.css). */}
      <div data-gathered={scrolled || open || undefined} className="bar pointer-events-auto relative mx-auto flex h-16 max-w-[1900px] items-center gap-2">
        <span aria-hidden className="bar-glass glass-bar absolute inset-y-0 -z-10 rounded-full" />
        <Link href="/" className="bar-start flex items-center gap-2.5"><Logo className="h-7" /><span className="font-display text-[17px] font-extrabold tracking-tight text-accent sm:text-[19px]">ANTPROOF</span></Link>
        {/* With the CA chip in the bar the nav sits tighter, so the row still fits the 1320px pill it gathers into. */}
        <nav aria-label="Main" className={cx("bar-start hidden items-center border-l border-dotted border-ink/40 min-[1440px]:flex", token ? "pl-3" : "gap-1 pl-4 min-[1440px]:ml-2")}>
          {LINKS.map(([href, name]) => <Link key={href} href={href} onClick={go(href)} aria-current={active(href) ? "page" : undefined} className={cx("relative rounded-full py-1.5 transition-colors", token ? "px-2" : "px-2.5", lit(href) ? "text-ink" : "text-ink-2 hover:text-ink")}>{lit(href) && <motion.span layoutId="nav" className="glass-clear absolute inset-0 -z-10 rounded-full" />}{name}</Link>)}
        </nav>
        <div className="bar-end ml-auto flex items-center gap-2">
          <TokenCA className="hidden lg:inline-flex" />
          <a href="https://x.com/AntProofTech" target="_blank" rel="noreferrer" aria-label="ANTPROOF on X" className={cx("hidden size-10 place-items-center rounded-full transition-colors hover:bg-ink/[0.07] sm:grid", token && "min-[1440px]:hidden!")}><svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden><path fill="currentColor" d={X_PATH} /></svg></a>
          {/* With the CA chip beside the full nav, X steps out of the bar; the footer keeps the link. */}
          <span className={cx("hidden h-8 border-l border-dotted border-ink/40 sm:block", token && "min-[1440px]:hidden!")} aria-hidden />
          <NetworkSwitch className="hidden sm:flex" />
          <Button className="glass-icon max-sm:h-10" onClick={toggle} aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}>{theme === "dark" ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}</Button>
          <WalletButton className="sm:h-12 sm:px-6 sm:text-base" />
          <Button className="glass-icon max-sm:h-10 min-[1440px]:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>{open ? <X size={18} /> : <Menu size={18} />}</Button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav aria-label="Mobile" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="panel pointer-events-auto absolute inset-x-3 top-[76px] grid grid-cols-2 gap-2 p-4 shadow-xl sm:inset-x-8 min-[1440px]:hidden">
            <TokenCA className="col-span-2 flex justify-self-center lg:hidden" />
            <NetworkSwitch className="col-span-2 mb-2 flex justify-self-center sm:hidden" />
            {LINKS.map(([href, name]) => <Link key={href} href={href} onClick={go(href)} aria-current={active(href) ? "page" : undefined} className="pill-tab h-12 justify-center">{name}</Link>)}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

// Each network is its own site, so the switch opens the same page on the other one. Checks and proofs live in one site's database, so their pages land on its home.
function NetworkSwitch({ className }: { className?: string }) {
  const { chainLabel, networks } = useSite();
  const path = usePathname();
  const tip = useId();
  const target = /^\/(check|proof|embed)\//.test(path) ? "/" : path;
  const segment = "relative flex h-full items-center rounded-full px-3.5";
  return (
    <div role="group" aria-label="Network" className={cx("glass-clear h-10 shrink-0 items-center gap-0.5 rounded-full p-1 text-[14px] sm:h-12", className)}>
      {(["Testnet", "Mainnet"] as const).map((name) => {
        const url = networks[name];
        if (name === chainLabel) return <span key={name} aria-current="true" className={cx(segment, "glass-clear glass-accent")}>{name}</span>;
        if (!url) return <span key={name} tabIndex={0} aria-disabled="true" aria-describedby={tip} className={cx(segment, "group cursor-default text-ink-3")}>{name}<span id={tip} role="tooltip" className="pointer-events-none absolute top-[calc(100%+10px)] right-0 rounded-full bg-ink px-3 py-1.5 text-[13px] whitespace-nowrap text-bg opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">Opens at launch</span></span>;
        return <a key={name} href={`${url.replace(/\/$/, "")}${target}`} className={cx(segment, "text-ink-2 transition-colors hover:text-ink")}>{name}</a>;
      })}
    </div>
  );
}
