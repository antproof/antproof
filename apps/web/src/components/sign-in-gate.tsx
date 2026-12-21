"use client";
import type { ReactNode } from "react";
import { Ant } from "./logo";
import { Button } from "./ui";
import { useSession } from "./use-session";
import { WalletButton } from "./wallet";

export function SignInGate({ title, children, fallback }: { title: string; children: ReactNode; fallback: ReactNode }) {
  const session = useSession();
  if (session.signedIn) return children;
  return (
    <div className="panel halftone grid grid-cols-1 items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_1.1fr]">
      <div><h2 className="text-[32px]">{title}</h2><p className="mt-3 max-w-[44ch] text-ink-2">Your wallet is your login. Signing the message costs no gas.</p><div className="mt-6">{session.connected ? <Button tone="accent" onClick={session.signIn} disabled={session.signing}>{session.signing && <Ant spin />}{session.signing ? "Sign in your wallet" : "Sign in"}</Button> : <WalletButton small={false} />}</div>{session.error && <p role="alert" className="mt-3 text-sm text-fail-ink">{session.error}</p>}</div>
      <div className="rounded-2xl border border-line bg-surface p-5">{fallback}</div>
    </div>
  );
}
