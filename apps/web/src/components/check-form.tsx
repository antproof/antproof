"use client";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { isAddress } from "viem";
import { post } from "@/lib/client-api";
import { chainName } from "@/lib/format";
import { stamp } from "@/lib/stamp";
import { Ant } from "./logo";
import { Button } from "./ui";

const NETWORKS = [[4663, "Mainnet"], [46630, "Testnet"]] as const;
const SAMPLES = [
  { label: "Tokenized AMZN", chainId: 46630, address: "0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02", skill: "token-core" },
  { label: "A mintable dollar", chainId: 46630, address: "0xcB87a61F711d1114dd3CC51264Fe2fCb7D461BFC", skill: "token-core" },
] as const;

export function CheckForm({ skills, defaultSkill = "pons-token", launch }: { skills: { id: string; name: string }[]; defaultSkill?: string; launch?: { symbol: string; address: string } }) {
  const router = useRouter();
  const id = useId();
  const [address, setAddress] = useState("");
  const [chainId, setChainId] = useState<number>(4663);
  const [skill, setSkill] = useState(defaultSkill);
  const check = useMutation({
    mutationFn: (body: { chainId: number; address: string; skill: string }) => post<{ id: string }>("/api/v1/checks?from=web", body),
    onSuccess: ({ id: checkId }) => router.push(`/check/${checkId}`),
  });
  const run = (body: { chainId: number; address: string; skill: string }) => {
    stamp({ address: body.address, network: chainName(body.chainId), pack: skills.find((s) => s.id === body.skill)?.name ?? body.skill });
    check.mutate(body);
  };
  const invalid = address.length > 0 && !isAddress(address.trim(), { strict: false });
  const message = check.error?.message ?? (invalid && address.trim().length >= 42 ? "That is not a contract address. It starts with 0x and has 42 characters." : null);

  const busy = check.isPending || check.isSuccess;

  return (
    <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); run({ chainId, address: address.trim(), skill }); }}>
      <label htmlFor={`${id}-address`} className="sr-only">Contract address</label>
      {/* One bar: the address and the button that checks it. The bar carries the focus ring for both. */}
      <div className="field flex h-14 items-center gap-2 pr-1.5 pl-6 has-[input:focus-visible]:border-ink has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent-ink">
        <input id={`${id}-address`} className="h-full min-w-0 flex-1 bg-transparent font-mono text-[15px] outline-none placeholder:text-ink-3" placeholder="0x… contract or token address" value={address} onChange={(e) => setAddress(e.target.value)} spellCheck={false} autoComplete="off" aria-invalid={invalid} aria-describedby={message ? `${id}-error` : undefined} />
        <Button type="submit" tone="accent" className="h-11 px-5" aria-label={busy ? "Checking" : "Check the rules"} disabled={busy || !isAddress(address.trim(), { strict: false })}><Ant className="size-4" spin={busy} /><span className="hidden sm:inline">{busy ? "Checking" : "Check the rules"}</span><span className="sm:hidden">{busy ? "…" : "Check"}</span></Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
        <div role="radiogroup" aria-label="Network" className="flex gap-1">
          {NETWORKS.map(([value, name]) => <button key={value} type="button" role="radio" aria-checked={chainId === value} onClick={() => { setChainId(value); if (value === 46630 && skill === "pons-token") setSkill("token-core"); }} className="pill-tab h-9 px-3.5 text-sm">{name}</button>)}
        </div>
        <label className="sr-only" htmlFor={`${id}-skill`}>Rule pack</label>
        <select id={`${id}-skill`} value={skill} onChange={(e) => setSkill(e.target.value)} className="field h-9 w-auto px-3.5 text-sm">{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">Try one: {[...(launch ? [{ label: `$${launch.symbol} from Pons`, chainId: 4663, address: launch.address, skill: "pons-token" }] : []), ...SAMPLES].map((s) => <button key={s.label} type="button" disabled={check.isPending} onClick={() => run({ chainId: s.chainId, address: s.address, skill: s.skill })} className="font-medium text-accent-ink underline-offset-4 hover:underline">{s.label}</button>)}</p>
      </div>
      {message && <p id={`${id}-error`} role="alert" className="px-2 text-sm text-fail-ink">{message}</p>}
    </form>
  );
}
