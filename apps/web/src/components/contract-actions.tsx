"use client";
import { useMutation } from "@tanstack/react-query";
import { BellRing, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/client-api";
import { Button, ButtonLink, cx } from "./ui";

export function ContractActions({ chainId, address, skillId }: { chainId: number; address: string; skillId: string }) {
  const router = useRouter();
  const check = useMutation({ mutationFn: () => post<{ id: string }>("/api/v1/checks?from=web", { chainId, address, skill: skillId }), onSuccess: ({ id }) => router.push(`/check/${id}`) });
  return (
    <div><div className="flex flex-wrap gap-2"><Button tone="accent" onClick={() => check.mutate()} disabled={check.isPending}><RotateCw size={16} strokeWidth={1.75} className={cx(check.isPending && "animate-spin")} />Check now</Button><ButtonLink href={`/watches?chain=${chainId}&address=${address}`}><BellRing size={16} strokeWidth={1.75} />Watch</ButtonLink></div>{check.error && <p role="alert" className="mt-2 text-sm text-fail-ink">{check.error.message}</p>}</div>
  );
}
