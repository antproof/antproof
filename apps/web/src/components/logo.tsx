import { ANT_BOX, ANT_PATH, LINK_PATH, LOGO_BOX } from "@/lib/logo";

export const Logo = ({ className = "h-7" }: { className?: string }) => (
  <svg viewBox={LOGO_BOX} className={className} role="img" aria-label="ANTPROOF">
    <path fill="var(--accent)" fillRule="evenodd" d={LINK_PATH} />
    <path fill="var(--ink)" d={ANT_PATH} />
  </svg>
);

export const Ant = ({ className = "size-4", spin = false }: { className?: string; spin?: boolean }) => (
  <svg viewBox={ANT_BOX} className={`${className} ${spin ? "ant-spin" : ""}`} aria-hidden>
    <path fill="currentColor" d={ANT_PATH} />
  </svg>
);
