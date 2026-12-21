"use client";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { GitCompareArrows, ScanSearch, Stamp } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client-api";
import { ago, chainName, shortAddress } from "@/lib/format";
import type { FeedItem } from "@/lib/queries";
import { cx } from "./ui";

const KINDS = { check: { icon: ScanSearch, name: "Checked" }, change: { icon: GitCompareArrows, name: "Changed" }, record: { icon: Stamp, name: "Recorded" } } as const;
const FILTERS = [["all", "Everything"], ["check", "Checks"], ["record", "Onchain"], ["change", "Changes"]] as const;

export function Feed({ initial, rows = 8 }: { initial: FeedItem[]; rows?: number }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [now, setNow] = useState<number | null>(null);
  const { data } = useQuery({ queryKey: ["feed"], queryFn: () => api<{ items: FeedItem[] }>("/api/v1/feed"), initialData: { items: initial }, refetchInterval: 6000 });
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);
  const kinds = FILTERS.filter(([key]) => key === "all" || data.items.some((i) => i.kind === key));
  const items = data.items.filter((i) => filter === "all" || i.kind === filter).slice(0, rows);

  return (
    <div className="panel overflow-hidden">
      <div role="tablist" aria-label="Filter activity" className="flex gap-1 overflow-x-auto border-b border-line p-2">
        {kinds.map(([key, name]) => <button key={key} role="tab" type="button" aria-selected={filter === key} onClick={() => setFilter(key)} className={cx("h-9 shrink-0 rounded-lg px-3 text-sm transition-colors", filter === key ? "bg-raised font-medium" : "text-ink-2 hover:text-ink")}>{name}</button>)}
      </div>
      <ul className="divide-y divide-line">
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const { icon: Icon, name } = KINDS[item.kind];
            return (
              <motion.li key={`${item.kind}-${item.id}`} layout="position" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                <Link href={item.href} className="grid grid-cols-[20px_1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 transition-colors hover:bg-raised/60 md:grid-cols-[20px_90px_minmax(120px,0.8fr)_1.4fr_160px_76px]">
                  <Icon size={17} strokeWidth={1.6} className="text-accent-ink" />
                  <span className="hidden text-ink-3 md:block">{name}</span>
                  <span className="truncate font-medium">{item.title} <span className="ml-1 font-mono text-xs font-normal text-ink-3">{shortAddress(item.address)}</span></span>
                  <span className="col-start-2 row-start-2 truncate text-sm text-ink-2 md:col-start-auto md:row-start-auto md:text-[15px]">{item.detail}</span>
                  <span className="hidden text-sm text-ink-3 md:block">{chainName(item.chainId)}</span>
                  <time dateTime={item.at} className="num text-right text-sm text-ink-3">{now ? ago(item.at, now) : ""}</time>
                </Link>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}
