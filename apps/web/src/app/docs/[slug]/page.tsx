import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TextLink } from "@/components/ui";
import { DOCS } from "@/lib/docs";
import { env } from "@/lib/env";

type Props = { params: Promise<{ slug: string }> };
const find = async ({ params }: Props) => {
  const { slug } = await params;
  const index = DOCS.findIndex((d) => d.slug === slug);
  return index < 0 ? notFound() : { doc: DOCS[index]!, next: DOCS[(index + 1) % DOCS.length]! };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { doc } = await find(props);
  return { title: doc.title, description: doc.note };
}

export default async function DocPage(props: Props) {
  const { doc, next } = await find(props);
  return <article><h1 className="text-[clamp(44px,4vw,80px)] capitalize">{doc.title}</h1><p className="mt-3 text-[17px] text-ink-2">{doc.note}</p><div className="prose-ant mt-8">{doc.body({ url: env().PUBLIC_URL })}</div><div className="mt-14 border-t border-line pt-6"><p className="text-sm text-ink-3">Next</p><TextLink href={`/docs/${next.slug}`} className="text-lg">{next.title}</TextLink></div></article>;
}
