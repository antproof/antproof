"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { api, post } from "@/lib/client-api";
import { chainName, shortAddress, when } from "@/lib/format";
import { CopyButton } from "./address";
import { Button } from "./ui";

type Watch = { id: string; chainId: number; address: string; skillId: string; intervalMinutes: number; webhookUrl: string | null; webhookSecret: string; nextRunAt: string; lastAnalysisId: string | null; deliveries: { id: string; event: string; statusCode: number | null; deliveredAt: string | null; attempts: number }[] };

export function WatchDesk({ skills, preset }: { skills: { id: string; name: string }[]; preset: { chainId: number; address: string } }) {
  const cache = useQueryClient();
  const refresh = () => cache.invalidateQueries({ queryKey: ["watches"] });
  const { data } = useQuery({ queryKey: ["watches"], queryFn: () => api<{ watches: Watch[] }>("/api/watches"), refetchInterval: 8000 });
  const add = useMutation({ mutationFn: (f: FormData) => post("/api/watches", Object.fromEntries(f)), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => api(`/api/watches/${id}`, { method: "DELETE" }), onSuccess: refresh });
  const test = useMutation({ mutationFn: (id: string) => post(`/api/watches/${id}`, {}), onSuccess: refresh });
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_1.5fr]">
      <form className="panel grid gap-4 p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); add.mutate(new FormData(e.currentTarget)); }}>
        <h2 className="text-2xl">New watch</h2>
        <label className="text-sm text-ink-2">Contract<input name="address" required defaultValue={preset.address} placeholder="0x…" className="field mt-1 font-mono text-[13px]" spellCheck={false} /></label>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-sm text-ink-2">Network<select name="chainId" defaultValue={preset.chainId} className="field mt-1"><option value={4663}>Mainnet</option><option value={46630}>Testnet</option></select></label>
          <label className="text-sm text-ink-2">Every<select name="intervalMinutes" className="field mt-1" defaultValue={360}><option value={60}>1 hour</option><option value={360}>6 hours</option><option value={1440}>24 hours</option></select></label>
        </div>
        <label className="text-sm text-ink-2">Rule pack<select name="skillId" defaultValue="token-core" className="field mt-1">{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="text-sm text-ink-2">Webhook URL, optional<input name="webhookUrl" type="url" placeholder="https://" className="field mt-1" /></label>
        <Button type="submit" tone="accent" disabled={add.isPending} className="justify-self-start"><BellRing size={16} strokeWidth={1.75} />{add.isPending ? "Saving" : "Watch contract"}</Button>
        {add.error && <p role="alert" className="text-sm text-fail-ink">{add.error.message}</p>}
      </form>
      <div>
        {data?.watches.length === 0 && <div className="panel halftone p-8"><h2 className="text-2xl">Your first watch goes here</h2><p className="mt-2 text-ink-2">The first check runs within seconds of saving, then repeats on your interval.</p></div>}
        <ul className="space-y-3">
          {data?.watches.map((w) => (
            <li key={w.id} className="panel p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><Link href={`/contract/${w.chainId}/${w.address}`} className="font-mono font-medium text-accent-ink underline-offset-4 hover:underline">{shortAddress(w.address, 10, 8)}</Link><p className="mt-1 text-sm text-ink-2">{chainName(w.chainId)}, {w.skillId}, every {w.intervalMinutes / 60} {w.intervalMinutes === 60 ? "hour" : "hours"}</p><p className="text-sm text-ink-3">Next check {when(w.nextRunAt)}</p></div>
                <div className="flex gap-2">{w.webhookUrl && <Button small onClick={() => test.mutate(w.id)} disabled={test.isPending}><Send size={14} strokeWidth={1.75} />Send test</Button>}<Button small className="glass-icon" aria-label={`Stop watching ${w.address}`} onClick={() => remove.mutate(w.id)}><Trash2 size={15} strokeWidth={1.75} /></Button></div>
              </div>
              {w.webhookUrl && <div className="mt-3 border-t border-line pt-3 text-sm"><p className="text-ink-2 [overflow-wrap:anywhere]">{w.webhookUrl}</p><p className="mt-1 flex items-center gap-1 text-ink-3">Signing secret <CopyButton value={w.webhookSecret} label="Copy signing secret" /></p>{w.deliveries.map((d) => <p key={d.id} className="mt-1 flex justify-between gap-3"><span className="font-mono text-[13px]">{d.event}</span><span className={d.deliveredAt ? "text-pass-ink" : "text-ink-2"}>{d.deliveredAt ? `Delivered, HTTP ${d.statusCode}` : d.attempts ? `Retrying${d.statusCode ? `, HTTP ${d.statusCode}` : ""}` : "Sending"}</span></p>)}</div>}
            </li>
          ))}
        </ul>
        {(remove.error ?? test.error) && <p role="alert" className="mt-3 text-sm text-fail-ink">{(remove.error ?? test.error)!.message}</p>}
      </div>
    </div>
  );
}
