"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, post } from "@/lib/client-api";
import { CATEGORIES } from "@/lib/inputs";
import { Ant } from "./logo";
import { Button, TextLink, VerdictTag } from "./ui";

type Listing = { id: string; status: "PENDING" | "LISTED" | "REJECTED"; reason: string | null; chainId: number; address: string };

export function ListingForm() {
  const router = useRouter();
  const submit = useMutation({ mutationFn: (f: FormData) => post<Listing>("/api/v1/listings", Object.fromEntries(f)) });
  const { data } = useQuery({ queryKey: ["listing", submit.data?.id], enabled: !!submit.data, queryFn: () => api<Listing>(`/api/v1/listings/${submit.data!.id}`), refetchInterval: (q) => (q.state.data && q.state.data.status !== "PENDING" ? false : 1500) });
  const pending = submit.isPending || (!!submit.data && (!data || data.status === "PENDING"));
  const listed = data?.status === "LISTED";
  useEffect(() => { if (listed) router.refresh(); }, [listed, router]);
  return (
    <form className="panel grid grid-cols-1 gap-4 p-5 sm:p-6 lg:grid-cols-2" onSubmit={(e) => { e.preventDefault(); submit.mutate(new FormData(e.currentTarget)); }}>
      <label className="text-sm text-ink-2">Contract<input name="address" required placeholder="0x…" className="field mt-1 font-mono text-[13px]" spellCheck={false} /></label>
      <label className="text-sm text-ink-2">Name<input name="name" required minLength={3} maxLength={60} className="field mt-1" /></label>
      <label className="text-sm text-ink-2">Network<select name="chainId" className="field mt-1"><option value={4663}>Mainnet</option><option value={46630}>Testnet</option></select></label>
      <label className="text-sm text-ink-2">Category<select name="category" className="field mt-1">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="text-sm text-ink-2 lg:col-span-2">What it does<textarea name="description" required minLength={3} maxLength={280} rows={2} className="field mt-1 h-auto py-3" /></label>
      <label className="text-sm text-ink-2">Website, optional<input name="website" type="url" placeholder="https://" className="field mt-1" /></label>
      <Button type="submit" tone="accent" disabled={pending} className="self-end justify-self-start">{pending && <Ant spin />}{pending ? "Rebuilding source" : "Submit for review"}</Button>
      <div aria-live="polite" className="lg:col-span-2">{submit.error && <p className="text-sm text-fail-ink">{submit.error.message}</p>}{listed && <><VerdictTag verdict="PASS" /><p className="mt-1">Source matches. The project is listed.</p><TextLink href={`/contract/${data.chainId}/${data.address}`}>Open its page</TextLink></>}{data?.status === "REJECTED" && <><VerdictTag verdict="FAIL" /><p className="mt-1">{data.reason}</p></>}</div>
    </form>
  );
}
