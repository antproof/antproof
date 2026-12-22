"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Answers every internal link click at once; the bar itself appears only if the next page takes longer than a blink.
export function NavProgress() {
  const path = usePathname();
  const [busy, setBusy] = useState(false);
  useEffect(() => setBusy(false), [path]);
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin || a.pathname === location.pathname) return;
      setBusy(true);
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, []);
  return <span aria-hidden className="nav-progress" data-busy={busy || undefined} />;
}
