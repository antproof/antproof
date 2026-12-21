"use client";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { isAddress } from "viem";
import { post } from "@/lib/client-api";
import { stamp } from "@/lib/stamp";
import { Ant } from "./logo";
import { Button, cx } from "./ui";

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
    stamp();
    check.mutate(body);
  };
  const invalid = address.length > 0 && !isAddress(address.trim(), { strict: false });
  const message = check.error?.message ?? (invalid && address.trim().length >= 42 ? "That is not a contract address. It starts with 0x and has 42 characters." : null);

  return (
    <form className="panel p-3" onSubmit={(event) => { event.preventDefault(); run({ chainId, address: address.trim(), skill }); }}>
      <label htmlFor={`${id}-address`} className="sr-only">Contract address</label>
      <input id={`${id}-address`} className="field h-14 border-0 bg-transparent font-mono text-[15px]" placeholder="0x… contract or token address" value={address} onChange={(e) => setAddress(e.target.value)} spellCheck={false} autoComplete="off" aria-invalid={invalid} aria-describedby={message ? `${id}-error` : undefined} />
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <div role="radiogroup" aria-label="Network" className="flex rounded-xl bg-raised p-1">
          {NETWORKS.map(([value, name]) => <button key={value} type="button" role="radio" aria-checked={chainId === value} onClick={() => { setChainId(value); if (value === 46630 && skill === "pons-token") setSkill("token-core"); }} className={cx("h-9 rounded-lg px-3 text-sm transition-colors", chainId === value ? "bg-surface font-medium text-ink" : "text-ink-2 hover:text-ink")}>{name}</button>)}
        </div>
        <label className="sr-only" htmlFor={`${id}-skill`}>Rule pack</label>
        <select id={`${id}-skill`} value={skill} onChange={(e) => setSkill(e.target.value)} className="field w-auto flex-1 text-sm">{skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <Button type="submit" tone="accent" className="w-full sm:w-auto" disabled={check.isPending || check.isSuccess || !isAddress(address.trim(), { strict: false })}><Ant className="size-4" spin={check.isPending || check.isSuccess} />{check.isPending || check.isSuccess ? "Checking" : "Check the rules"}</Button>
      </div>
      {message && <p id={`${id}-error`} role="alert" className="mt-3 px-1 text-sm text-fail-ink">{message}</p>}
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pb-1 text-sm text-ink-3">Try one: {[...(launch ? [{ label: `$${launch.symbol} from Pons`, chainId: 4663, address: launch.address, skill: "pons-token" }] : []), ...SAMPLES].map((s) => <button key={s.label} type="button" disabled={check.isPending} onClick={() => run({ chainId: s.chainId, address: s.address, skill: s.skill })} className="font-medium text-accent-ink underline-offset-4 hover:underline">{s.label}</button>)}</p>
    </form>
  );
}
