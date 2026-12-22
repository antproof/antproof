import { Ant } from "@/components/logo";
import { ButtonLink, Wrap } from "@/components/ui";

export default function NotFound() {
  return <Wrap className="grid min-h-[65svh] content-center justify-items-start py-16"><Ant className="size-20 text-accent" /><h1 className="mt-6 text-[clamp(48px,5.4vw,112px)] capitalize">Nothing printed here</h1><p className="mt-4 text-[17px] text-ink-2">This page or proof is not on file. An address always works.</p><ButtonLink href="/" tone="accent" className="mt-7">Check a contract</ButtonLink></Wrap>;
}
