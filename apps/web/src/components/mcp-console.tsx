"use client";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { CopyButton } from "./address";
import { Ant } from "./logo";
import { Button, cx } from "./ui";

const TOOLS = [
  { name: "list_skills", ask: "Which skills can you run?", args: {} },
  { name: "run_rule_check", ask: "Can anyone mint more of this token?", args: { chainId: 46630, address: "0xcB87a61F711d1114dd3CC51264Fe2fCb7D461BFC", skill: "token-core" } },
  { name: "inspect_contract", ask: "Is this a proxy, and who controls it?", args: { chainId: 46630, address: "0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02" } },
  { name: "verify_source", ask: "Is the published source the real code?", args: { chainId: 4663, address: "0x90851e72e9AaabDF4C0EF799C9d4713D56Eb1385" } },
] as const;

type Reply = { result?: { content: { text: string }[]; isError?: boolean }; error?: { message: string } };

export function McpConsole({ url }: { url: string }) {
  const [index, setIndex] = useState(0);
  const tool = TOOLS[index]!;
  const call = useMutation({
    mutationFn: async (selected: (typeof TOOLS)[number]) => {
      const started = performance.now();
      const response = await fetch("/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: selected.name, arguments: selected.args } }) });
      const data = (await response.json()) as Reply;
      const text = data.result?.content[0]?.text;
      if (!text || data.result?.isError) throw new Error(text ?? data.error?.message ?? "The server did not answer.");
      return { text, ms: Math.round(performance.now() - started) };
    },
  });
  const { mutate } = call;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      seen.disconnect();
      mutate(TOOLS[0]);
    }, { rootMargin: "120px" });
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, [mutate]);
  const command = `claude mcp add --transport http antproof ${url}`;
  return (
    <div ref={box} className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.5fr] [&>*]:min-w-0">
      <div className="panel flex flex-col p-4">
        <div role="tablist" aria-label="MCP tools" className="space-y-1">
          {TOOLS.map((t, i) => <button key={t.name} type="button" role="tab" aria-selected={i === index} onClick={() => { setIndex(i); call.reset(); }} className={cx("w-full rounded-[24px] px-5 py-3.5 text-left transition-colors", i === index ? "glass-clear glass-accent [&>span:last-child]:text-white/80" : "hover:bg-raised")}><span className="block font-medium">{t.ask}</span><span className="mt-0.5 block font-mono text-[13px] text-ink-3">{t.name}</span></button>)}
        </div>
        <div className="mt-auto border-t border-line px-3 pt-4 pb-2"><p className="text-sm text-ink-2">Connect Claude Code</p><div className="mt-1.5 flex items-start gap-1"><code className="font-mono text-[13px] [overflow-wrap:anywhere]">{command}</code><CopyButton value={command} /></div></div>
      </div>
      <div className="flex h-[480px] flex-col overflow-hidden rounded-[40px] bg-[#070607] text-[#f2f1ee] dark:border dark:border-line">
        <div className="flex items-center justify-between gap-4 border-b border-dotted border-white/25 p-4 pl-8"><code className="truncate font-mono text-[13px] text-[#c9c7c2]">tools/call {tool.name}</code><Button tone="accent" small onClick={() => call.mutate(tool)} disabled={call.isPending}><Ant className="size-3.5" spin={call.isPending} />{call.isPending ? "Running" : "Run tool"}</Button></div>
        <pre tabIndex={0} aria-label="Tool output" className="flex-1 overflow-auto px-8 py-6 font-mono text-[13px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">{call.data ? call.data.text : call.error ? <span className="text-[#f08d79]">{call.error.message}</span> : Object.keys(tool.args).length ? JSON.stringify(tool.args, null, 2) : "This tool takes no arguments."}</pre>
        {call.data && <p className="num border-t border-dotted border-white/25 px-8 py-3 font-mono text-[13px] text-[#c9c7c2]">Answered in {call.data.ms < 950 ? `${call.data.ms} ms` : `${(call.data.ms / 1000).toFixed(1)} s`}</p>}
      </div>
    </div>
  );
}
