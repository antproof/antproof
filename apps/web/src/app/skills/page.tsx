import { SKILLS } from "@antproof/engine/skills";
import type { Metadata } from "next";
import { Hash } from "@/components/address";
import { PageHead, TextLink, VerdictTag, Wrap } from "@/components/ui";
import { count } from "@/lib/format";
import { getServer } from "@/lib/server";

export const metadata: Metadata = { title: "Skills", description: "Versioned rule packs with content hashes published in AntProofRegistry." };

export default async function Skills() {
  const { db, deployment } = getServer();
  const published = new Map((await db.skillVersion.findMany()).map((v) => [v.key, v]));
  return (
    <Wrap>
      <PageHead title="Rules you can read, hashes you can match" note="A skill is a rule pack plus the steps an agent follows to run it. Each version is hashed and the hash is published onchain, so a silent edit would not match."><TextLink href="/api/v1/skills">Manifest JSON</TextLink></PageHead>
      <nav aria-label="Skills" className="mb-6 flex gap-2 overflow-x-auto pb-1">{SKILLS.map((s) => <a key={s.id} href={`#${s.id}`} className="glass glass-sm">{s.name}</a>)}</nav>
      <div className="space-y-6">
        {SKILLS.map((s) => {
          const record = published.get(s.key);
          const matches = record?.contentHash === s.hash;
          return (
            <article key={s.id} id={s.id} className="panel grid overflow-hidden lg:grid-cols-[1fr_1.5fr]">
              <div className="halftone border-b border-line p-6 lg:border-r lg:border-b-0">
                <p className="font-mono text-[13px] text-accent-ink">{s.id}@{s.version}</p>
                <h2 className="mt-2 text-[34px]">{s.name}</h2><p className="mt-3 text-ink-2">{s.purpose}</p>
                <p className="mt-5 text-sm text-ink-3">Reads</p><p>{s.patterns.join(", ")}</p>
                <p className="mt-4 text-sm text-ink-3">Content hash</p><Hash value={s.hash} />
                {record && <div className="mt-4"><VerdictTag verdict={matches ? "PASS" : "FAIL"} /><p className="mt-1 text-sm text-ink-2">{matches ? "Registry hash matches" : "Registry hash differs"}, block {count(record.blockNumber)}</p><Hash value={record.txHash} chainId={deployment.chainId} kind="tx" /></div>}
              </div>
              <ol className="divide-y divide-line">{s.rules.map((r) => <li key={r.id}><details className="group"><summary className="flex list-none items-baseline justify-between gap-4 px-6 py-4 transition-colors hover:bg-raised/50 [&::-webkit-details-marker]:hidden"><span><span className="font-medium">{r.question}</span><span className="mt-0.5 block text-sm text-ink-3">{r.title}</span></span><span className="shrink-0 font-mono text-[13px] text-ink-3">{r.id}</span></summary><p className="max-w-[64ch] px-6 pb-4 text-ink-2">{r.limitation}</p></details></li>)}</ol>
            </article>
          );
        })}
      </div>
    </Wrap>
  );
}
