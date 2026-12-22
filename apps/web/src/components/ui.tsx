import type { SourceStatus, Verdict } from "@antproof/engine/client";
import { Check, CircleHelp, Minus, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { SOURCE_LABEL, VERDICT_LABEL } from "@/lib/format";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export const Wrap = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cx("mx-auto w-full max-w-[2012px] px-4 sm:px-8 lg:px-14", className)}>{children}</div>;

// The solid play triangle Caldera-style buttons and links end with.
export const Tri = ({ className = "size-2.5" }: { className?: string }) => <svg viewBox="0 0 10 12" className={cx("shrink-0", className)} aria-hidden><path d="M0 0v12l10-6z" fill="currentColor" /></svg>;

export const Display = ({ as: Tag = "h2", className, children }: { as?: "h1" | "h2"; className?: string; children: ReactNode }) => <Tag className={cx("text-[clamp(40px,3.9vw,80px)] capitalize", className)}>{children}</Tag>;

export function SectionHead({ title, note, action, center }: { title: string; note?: string; action?: { href: string; label: string }; center?: boolean }) {
  return (
    <div className={cx("mb-10 flex flex-wrap gap-x-8 gap-y-5", center ? "flex-col items-center text-center" : "items-end justify-between")}>
      <div className={cx("max-w-[1100px]", center && "flex flex-col items-center")}>
        <Display>{title}</Display>
        {note && <p className="mt-4 max-w-[60ch] text-[18px] text-ink-2">{note}</p>}
      </div>
      {action && <ButtonLink href={action.href}>{action.label}<Tri /></ButtonLink>}
    </div>
  );
}

export const TextLink = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
  <Link href={href} className={cx("group inline-flex items-center gap-2 font-medium text-accent-ink underline-offset-4 hover:underline", className)}>
    {children}
    <Tri className="size-2 transition-transform duration-150 group-hover:translate-x-0.5" />
  </Link>
);

type Tone = "accent" | "ink" | "plain";
type Size = { small?: boolean; large?: boolean };
const glass = (tone: Tone, { small, large }: Size, className?: string) => cx("glass", tone === "accent" && "glass-accent", tone === "ink" && "glass-ink", small && "glass-sm", large && "glass-lg", className);
export const Button = ({ tone = "plain", small, large, className, ...props }: ComponentProps<"button"> & Size & { tone?: Tone }) => <button type="button" {...props} className={glass(tone, { small, large }, className)} />;
export const ButtonLink = ({ tone = "plain", small, large, className, ...props }: ComponentProps<typeof Link> & Size & { tone?: Tone }) => <Link {...props} className={glass(tone, { small, large }, className)} />;

const VERDICT_STYLE: Record<Verdict, { icon: typeof Check; mark: string; text: string }> = {
  PASS: { icon: Check, mark: "bg-pass text-white dark:text-[#10201c]", text: "text-pass-ink" },
  FAIL: { icon: X, mark: "bg-fail text-white dark:text-[#240c07]", text: "text-fail-ink" },
  UNKNOWN: { icon: CircleHelp, mark: "bg-raised text-ink-2", text: "text-ink-2" },
  NOT_APPLICABLE: { icon: Minus, mark: "bg-raised text-ink-3", text: "text-ink-3" },
  ERROR: { icon: TriangleAlert, mark: "bg-raised text-ink-2", text: "text-ink-2" },
};

export function VerdictMark({ verdict, size = 22 }: { verdict: Verdict; size?: number }) {
  const { icon: Icon, mark } = VERDICT_STYLE[verdict];
  return <span className={cx("inline-grid shrink-0 place-items-center rounded-[7px]", mark)} style={{ width: size, height: size }} aria-hidden><Icon size={size * 0.62} strokeWidth={2.4} /></span>;
}

export const VerdictTag = ({ verdict }: { verdict: Verdict }) => (
  <span className={cx("inline-flex items-center gap-2 text-sm font-medium", VERDICT_STYLE[verdict].text)}><VerdictMark verdict={verdict} size={18} />{VERDICT_LABEL[verdict]}</span>
);

export const SourceTag = ({ status }: { status: string | null }) => {
  const good = status === "EXACT_MATCH" || status === "VERIFIED_UPGRADEABLE";
  return <span className={cx("inline-flex h-6 shrink-0 items-center rounded-full whitespace-nowrap px-2.5 text-[13px]", good ? "bg-lemon text-[#070607]" : status === "MISMATCH" ? "bg-fail/12 text-fail-ink" : "bg-raised text-ink-2")}>{SOURCE_LABEL[status as SourceStatus] ?? "Unchecked"}</span>;
};

export type Counts = { passCount: number; failCount: number; unknownCount: number; errorCount?: number };

// Verdict share with a 2px surface gap between segments.
export function VerdictBar({ passCount, failCount, unknownCount, errorCount = 0 }: Counts) {
  const parts = [["Pass", passCount, "bg-pass"], ["Fail", failCount, "bg-fail"], ["Unknown", unknownCount + errorCount, "bg-mute"]] as const;
  return (
    <div>
      <div className="flex h-2 gap-0.5" aria-hidden>{parts.filter(([, n]) => n).map(([name, n, color]) => <span key={name} className={cx("rounded-[3px]", color)} style={{ flexGrow: n }} />)}</div>
      <p className="mt-2 flex gap-3 text-[13px] text-ink-2">{parts.filter(([, n]) => n).map(([name, n]) => <span key={name}><span className="num font-medium text-ink">{n}</span> {name.toLowerCase()}</span>)}</p>
    </div>
  );
}

export const Facts = ({ rows }: { rows: [string, ReactNode][] }) => (
  <dl className="divide-y divide-line">{rows.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-6 py-2.5"><dt className="shrink-0 text-ink-3">{k}</dt><dd className="min-w-0 text-right [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
);

// Holds the space of content that is still streaming in, so nothing jumps when it lands.
export const Placeholder = ({ className }: { className?: string }) => <div aria-hidden className={cx("rounded-[32px] bg-ink/[0.05]", className)} />;

export function PageHead({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 pt-12 pb-12 sm:pt-20">
      <div className="max-w-[1100px]"><Display as="h1" className="text-[clamp(48px,5.4vw,112px)]">{title}</Display>{note && <p className="mt-5 max-w-[62ch] text-[18px] text-ink-2">{note}</p>}</div>
      {children}
    </header>
  );
}

export const Notice = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="panel halftone p-10 text-center"><p className="font-display text-[28px] font-extrabold capitalize">{title}</p>{children && <div className="mx-auto mt-3 max-w-[52ch] text-ink-2">{children}</div>}</div>
);
