"use client";
import { useState } from "react";
import { keccak256, stringToHex } from "viem";
import { Hash } from "./address";
import { Ant } from "./logo";
import { useSite } from "./providers";
import { Button } from "./ui";
import { STAGE_LABEL, useRecord } from "./use-record";

export function ReceiptForm() {
  const { chainId } = useSite();
  const record = useRecord();
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [tool, setTool] = useState("run_rule_check");
  const [tx, setTx] = useState<string | null>(null);
  const [inputHash, outputHash] = [keccak256(stringToHex(input)), keccak256(stringToHex(output))];
  const ready = input.trim() && output.trim() && tool.trim() && new TextEncoder().encode(tool).length <= 31;
  return (
    <form className="panel grid gap-4 p-5 sm:p-6" onSubmit={async (e) => { e.preventDefault(); setTx(await record.recordReceipt(inputHash, outputHash, stringToHex(tool, { size: 32 }))); }}>
      <label className="text-sm text-ink-2">Task or prompt<textarea value={input} onChange={(e) => setInput(e.target.value)} rows={3} className="field mt-1 h-auto py-3 text-ink" /></label>
      {input && <Hash value={inputHash} />}
      <label className="text-sm text-ink-2">Answer<textarea value={output} onChange={(e) => setOutput(e.target.value)} rows={3} className="field mt-1 h-auto py-3 text-ink" /></label>
      {output && <Hash value={outputHash} />}
      <label className="text-sm text-ink-2">Tool name<input value={tool} maxLength={31} onChange={(e) => setTool(e.target.value)} className="field mt-1 font-mono text-[13px]" /></label>
      <Button type="submit" tone="accent" disabled={!ready || record.busy} className="justify-self-start">{record.busy && <Ant spin />}{record.busy ? STAGE_LABEL[record.stage] : "Record receipt"}</Button>
      <div aria-live="polite">{record.error && <p className="text-sm text-fail-ink">{record.error}</p>}{tx && <p className="flex items-center gap-2 font-medium text-pass-ink">Recorded <Hash value={tx} chainId={chainId} kind="tx" /></p>}</div>
    </form>
  );
}
