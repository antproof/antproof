import type { ReactNode } from "react";
import { DocsNav } from "@/components/docs-nav";
import { Wrap } from "@/components/ui";
import { DOCS } from "@/lib/docs";

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <Wrap className="grid grid-cols-1 gap-x-14 gap-y-6 pt-8 lg:grid-cols-[220px_minmax(0,1fr)]"><DocsNav docs={DOCS.map(({ slug, title, group }) => ({ slug, title, group }))} /><div className="min-w-0">{children}</div></Wrap>;
}
