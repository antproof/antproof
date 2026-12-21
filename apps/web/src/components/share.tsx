"use client";
import { Code2, Link2, Share2 } from "lucide-react";
import { useState } from "react";
import { useSite } from "./providers";
import { Button } from "./ui";

export function Share({ path, text, embed }: { path: string; text: string; embed?: string }) {
  const { publicUrl } = useSite();
  const [copied, setCopied] = useState<string | null>(null);
  const url = `${publicUrl}${path}`;
  const copy = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1400);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <a className="glass glass-sm" href={`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer"><Share2 size={15} strokeWidth={1.75} />Post on X</a>
      <Button small onClick={() => copy("link", url)}><Link2 size={15} strokeWidth={1.75} />{copied === "link" ? "Copied" : "Copy link"}</Button>
      {embed && <Button small onClick={() => copy("embed", `<iframe src="${publicUrl}${embed}" width="360" height="430" style="border:0" loading="lazy" title="ANTPROOF result"></iframe>`)}><Code2 size={15} strokeWidth={1.75} />{copied === "embed" ? "Copied" : "Embed"}</Button>}
    </div>
  );
}
