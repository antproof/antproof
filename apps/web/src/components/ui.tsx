import type { SourceStatus, Verdict } from "@antproof/engine/client";
import { ArrowRight, Check, CircleHelp, Minus, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { SOURCE_LABEL, VERDICT_LABEL } from "@/lib/format";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

export const Wrap = ({ className, children }: { className?: string; children: ReactNode }) => <div className={cx("mx-auto w-full max-w-[1280px] px-4 sm:px-6", className)}>{children}</div>;

export function SectionHead({ title, note, action }: { title: string; note?: string; action?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div>
        <h2 className="text-[32px] sm:text-[44px]">{title}</h2>
        {note && <p className="mt-3 max-w-[60ch] text-ink-2">{note}</p>}
      </div>
      {action && <TextLink href={action.href}>{action.label}</TextLink>}
    </div>
  );
}

export const TextLink = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
  <Link href={href} className={cx("group inline-flex items-center gap-1.5 font-medium text-accent-ink underline-offset-4 hover:underline", className)}>
    {children}
    <ArrowRight size={16} strokeWidth={1.75} className="transition-transform duration-150 group-hover:translate-x-0.5" />
  </Link>
);

type Tone = "accent" | "plain";
const glass = (tone: Tone, small?: boolean, className?: string) => cx("glass", tone === "accent" && "glass-accent", small && "glass-sm", className);
export const Button = ({ tone = "plain", small, className, ...props }: ComponentProps<"button"> & { tone?: Tone; small?: boolean }) => <button type="button" {...props} className={glass(tone, small, className)} />;
export const ButtonLink = ({ tone = "plain", small, className, ...props }: ComponentProps<typeof Link> & { tone?: Tone; small?: boolean }) => <Link {...props} className={glass(tone, small, className)} />;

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
  return <span className={cx("inline-flex h-6 shrink-0 items-center rounded-md whitespace-nowrap px-2 text-[13px]", good ? "bg-pass/12 text-pass-ink" : status === "MISMATCH" ? "bg-fail/12 text-fail-ink" : "bg-raised text-ink-2")}>{SOURCE_LABEL[status as SourceStatus] ?? "Unchecked"}</span>;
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

export function PageHead({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 pt-10 pb-8 sm:pt-14">
      <div className="max-w-[720px]"><h1 className="text-[38px] sm:text-[54px]">{title}</h1>{note && <p className="mt-4 max-w-[62ch] text-[17px] text-ink-2">{note}</p>}</div>
      {children}
    </header>
  );
}

export const Notice = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="panel halftone p-8 text-center"><p className="font-display text-xl font-semibold">{title}</p>{children && <div className="mx-auto mt-3 max-w-[52ch] text-ink-2">{children}</div>}</div>
);
