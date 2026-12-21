"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, Moon, Sun, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./logo";
import { useSite, useTheme } from "./providers";
import { Button, cx } from "./ui";
import { WalletButton } from "./wallet";

const LINKS = [["/proofs", "Proofs"], ["/skills", "Skills"], ["/agents", "Agents"], ["/workbench", "Workbench"], ["/explore", "Explore"], ["/directory", "Directory"], ["/watches", "Watches"], ["/docs", "Docs"]] as const;

export function Header() {
  const path = usePathname();
  const { theme, toggle } = useTheme();
  const { chainLabel } = useSite();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const active = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-5 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5"><Logo className="h-7" /><span className="font-display text-[18px] font-semibold tracking-tight">ANTPROOF</span></Link>
        <span className="hidden rounded-md bg-raised px-2 py-0.5 text-[13px] text-ink-2 sm:inline">{chainLabel}</span>
        <nav aria-label="Main" className="ml-auto hidden items-center lg:flex">
          {LINKS.map(([href, name]) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={cx("relative px-3 py-2 text-[14px] transition-colors", active(href) ? "text-ink" : "text-ink-2 hover:text-ink")}>{name}{active(href) && <motion.span layoutId="nav" className="absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-accent" />}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <Button small className="glass-icon" onClick={toggle} aria-label={theme === "dark" ? "Use light theme" : "Use dark theme"}>{theme === "dark" ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}</Button>
          <WalletButton />
          <Button small className="glass-icon lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>{open ? <X size={16} /> : <Menu size={16} />}</Button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav aria-label="Mobile" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="absolute inset-x-0 top-16 grid grid-cols-2 gap-1 border-b border-line bg-bg p-4 lg:hidden">
            {LINKS.map(([href, name]) => <Link key={href} href={href} className={cx("rounded-lg px-3 py-3", active(href) ? "bg-raised" : "text-ink-2")}>{name}</Link>)}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
