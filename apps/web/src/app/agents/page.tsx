import type { Metadata } from "next";
import { Hash } from "@/components/address";
import { ClientSetup } from "@/components/client-setup";
import { McpConsole } from "@/components/mcp-console";
import { ReceiptForm } from "@/components/receipt-form";
import { PageHead, SectionHead, Wrap } from "@/components/ui";
import { env } from "@/lib/env";
import { when } from "@/lib/format";
import { getServer } from "@/lib/server";

export const metadata: Metadata = { title: "Agents", description: "Connect any MCP client to ANTPROOF and check contracts from your agent." };

const TOOLS = [
  ["inspect_contract", "Account kind, proxy layout, owner, roles and token data at the latest block"],
  ["verify_source", "Recompiles published source and compares it with the deployed bytecode"],
  ["run_rule_check", "Runs a skill and returns verdict, evidence and reach for each rule"],
  ["get_check", "Picks up a check by id, including one that was still running"],
  ["read_proof", "Reads an onchain proof by proof id or transaction hash"],
  ["recheck_proof", "Runs the same skill again and lists what changed since the proof"],
  ["list_skills", "Lists skills with versions, content hashes and registry keys"],
] as const;

export default async function Agents() {
  const { db, deployment } = getServer();
  const url = `${env().PUBLIC_URL}/mcp`;
  const receipts = await db.receipt.findMany({ orderBy: { recordedAt: "desc" }, take: 8 });
  return (
    <Wrap>
      <PageHead title="Give your agent a rulebook" note="One MCP endpoint, seven tools, any client. Tools read public chain state, and signing stays in your wallet." />
      <McpConsole url={url} />
      <section className="pt-20"><SectionHead title="Connect a client" note="The transport is streamable HTTP. No key, no account." /><ClientSetup url={url} /></section>
      <section className="pt-20"><SectionHead title="Seven tools" /><ul className="panel divide-y divide-line">{TOOLS.map(([name, text]) => <li key={name} className="grid grid-cols-1 gap-x-6 gap-y-1 px-5 py-3.5 sm:grid-cols-[200px_1fr]"><code className="font-mono text-sm text-accent-ink">{name}</code><span className="text-ink-2">{text}</span></li>)}</ul></section>
      <section id="receipts" className="pt-20">
        <SectionHead title="Receipts for agent work" note="Hash what went in and what came out, then record the pair. The text stays in your browser and only the hashes go onchain." />
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <ReceiptForm />
          <div className="panel p-5 sm:p-6"><h3 className="text-2xl">{receipts.length ? "Latest receipts" : "What a receipt holds"}</h3>
            {receipts.length ? <ul className="mt-3 divide-y divide-line">{receipts.map((r) => <li key={`${r.txHash}-${r.logIndex}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5"><span className="font-medium">{r.tool}</span><Hash value={r.txHash} chainId={deployment.chainId} kind="tx" /><span className="text-sm text-ink-3">{when(r.recordedAt)}</span></li>)}</ul>
              : <dl className="mt-3 divide-y divide-line">{[["agent", "Wallet that recorded it"], ["inputHash", "keccak256 of the prompt or task"], ["outputHash", "keccak256 of the answer"], ["tool", "Up to 31 characters naming the tool"]].map(([k, v]) => <div key={k} className="flex justify-between gap-6 py-2.5"><dt className="font-mono text-sm text-accent-ink">{k}</dt><dd className="text-right text-ink-2">{v}</dd></div>)}</dl>}
          </div>
        </div>
      </section>
    </Wrap>
  );
}
