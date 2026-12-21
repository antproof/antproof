"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

export function DocsNav({ docs }: { docs: { slug: string; title: string; group: string }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Documentation" className="flex gap-1 overflow-x-auto border-b border-line pb-3 lg:sticky lg:top-24 lg:block lg:self-start lg:border-0">
      {["Start", "Understand", "Build"].map((group) => <div key={group} className="flex shrink-0 gap-1 lg:mb-6 lg:block"><p className="mb-2 hidden px-3 text-sm text-ink-3 lg:block">{group}</p>{docs.filter((d) => d.group === group).map((d) => <Link key={d.slug} href={`/docs/${d.slug}`} aria-current={path === `/docs/${d.slug}` ? "page" : undefined} className={cx("block shrink-0 rounded-lg px-3 py-1.5 text-[15px] transition-colors", path === `/docs/${d.slug}` ? "bg-raised font-medium" : "text-ink-2 hover:text-ink")}>{d.title}</Link>)}</div>)}
    </nav>
  );
}
