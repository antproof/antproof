"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Boxes, Coins, Images, KeyRound, ScanLine, Wallet } from "lucide-react";
import { useState } from "react";
import { ButtonLink, cx, Tri } from "./ui";

export type SkillCard = { id: string; name: string; purpose: string; patterns: string[]; rules: string[] };
const ICONS: Record<string, typeof Coins> = { "pons-token": Coins, "token-core": Boxes, "control-surface": KeyRound, "source-match": ScanLine, "smart-account": Wallet, "nft-collection": Images };

// The chosen pack opens as an orange glass card; the rest wait as clear glass, and its rules fill the violet panel.
export function SkillTabs({ skills }: { skills: SkillCard[] }) {
  const [id, setId] = useState(skills[0]!.id);
  const skill = skills.find((s) => s.id === id)!;
  return (
    <div className="mx-auto grid max-w-[1180px] grid-cols-1 gap-4 lg:grid-cols-[0.75fr_1.25fr]">
      <div role="tablist" aria-label="Rule packs" className="flex flex-col gap-2">
        {skills.map((s) => {
          const Icon = ICONS[s.id] ?? Boxes;
          const on = s.id === id;
          return (
            <button key={s.id} type="button" role="tab" aria-selected={on} onClick={() => setId(s.id)} className={cx("glass-clear rounded-[32px] px-8 text-left transition-transform duration-200 ease-out", on ? "glass-accent py-8" : "py-4 hover:-translate-y-0.5")}>
              {on && <span className="mb-10 grid size-14 place-items-center rounded-2xl bg-white text-accent-deep"><Icon size={24} strokeWidth={1.5} /></span>}
              <span className={cx("block font-display font-extrabold", on ? "text-[clamp(32px,2.4vw,48px)] leading-none" : "text-2xl")}>{s.name}</span>
              {on && <span className="mt-3 block text-white/90">{s.purpose}</span>}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" aria-label={skill.name} className="relative flex min-h-[460px] flex-col overflow-hidden rounded-[40px] bg-[#524ae9] p-8 text-white sm:p-12" style={{ backgroundImage: "radial-gradient(circle, #5a52ec 2.6px, transparent 3.2px)", backgroundSize: "12px 12px" }}>
        <AnimatePresence mode="wait">
          <motion.div key={skill.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }} className="flex flex-1 flex-col">
            <p className="text-[15px]">{skill.rules.length} {skill.rules.length === 1 ? "question" : "questions"} it asks</p>
            <ol className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2.5 text-[clamp(18px,1.3vw,22px)] sm:grid-cols-2">{skill.rules.map((r) => <li key={r} className="flex items-baseline gap-3"><Tri className="size-2 translate-y-[-2px] text-accent" />{r}</li>)}</ol>
            <div className="mt-auto pt-10">
              <p className="text-[14px]">Reads contracts like</p>
              <ul className="mt-3 flex flex-wrap gap-2">{skill.patterns.map((p) => <li key={p} className="rounded-full bg-black/20 px-3 py-1 text-[14px]">{p}</li>)}</ul>
              <ButtonLink href={`/?skill=${skill.id}#main`} tone="accent" className="mt-8">Check with {skill.name}<Tri /></ButtonLink>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
