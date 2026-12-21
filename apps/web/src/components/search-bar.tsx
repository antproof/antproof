import { Search } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./ui";

export const SearchBar = ({ action, initial, placeholder, children }: { action: string; initial: string; placeholder: string; children?: ReactNode }) => (
  <form action={action} role="search" className="flex w-full flex-wrap gap-2 md:w-auto md:min-w-[440px] md:flex-nowrap">
    {children}
    <input name="q" type="search" defaultValue={initial} placeholder={placeholder} aria-label={placeholder} className="field flex-1 text-sm" spellCheck={false} />
    <Button type="submit" aria-label="Search" className="w-11 !px-0"><Search size={17} strokeWidth={1.75} /></Button>
  </form>
);
