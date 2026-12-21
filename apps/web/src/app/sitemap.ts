import type { MetadataRoute } from "next";
import { DOCS } from "@/lib/docs";
import { env } from "@/lib/env";
import { getServer } from "@/lib/server";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env().PUBLIC_URL;
  const proofs = await getServer().db.proof.findMany({ orderBy: { recordedAt: "desc" }, take: 1000, select: { id: true, recordedAt: true } });
  const pages = ["", "/proofs", "/skills", "/agents", "/workbench", "/explore", "/directory", "/network", "/watches", "/official", "/docs", ...DOCS.map((d) => `/docs/${d.slug}`)];
  return [...pages.map((p) => ({ url: `${base}${p}` })), ...proofs.map((p) => ({ url: `${base}/proof/${p.id}`, lastModified: p.recordedAt }))];
}
