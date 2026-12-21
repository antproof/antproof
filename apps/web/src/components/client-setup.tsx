"use client";
import { useState } from "react";
import { CopyButton } from "./address";
import { cx } from "./ui";

export function ClientSetup({ url }: { url: string }) {
  const [active, setActive] = useState(0);
  const body = `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"run_rule_check","arguments":{"chainId":4663,"address":"0x90851e72e9AaabDF4C0EF799C9d4713D56Eb1385","skill":"token-core"}}}`;
  const clients = [
    ["Claude Code", `claude mcp add --transport http antproof ${url}`],
    ["Codex CLI", `codex mcp add antproof --url ${url}`],
    ["JSON config", JSON.stringify({ mcpServers: { antproof: { type: "http", url } } }, null, 2)],
    ["cURL", `curl -s ${url} \\\n  -H 'content-type: application/json' \\\n  -H 'accept: application/json, text/event-stream' \\\n  -d '${body}'`],
  ] as const;
  const [, code] = clients[active]!;
  return (
    <div className="overflow-hidden rounded-[18px] bg-[#1a1613] text-[#f1eae0]">
      <div role="tablist" aria-label="Client" className="flex gap-1 overflow-x-auto border-b border-white/10 p-2">{clients.map(([name], i) => <button key={name} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)} className={cx("h-9 shrink-0 rounded-lg px-3 text-sm transition-colors", i === active ? "bg-white/12 font-medium" : "text-[#b9afa2] hover:text-white")}>{name}</button>)}</div>
      <div className="flex min-h-[140px] items-start gap-2 p-5"><pre className="flex-1 overflow-x-auto font-mono text-[13px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{code}</pre><CopyButton value={code} /></div>
    </div>
  );
}
