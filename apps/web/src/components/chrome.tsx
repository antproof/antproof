"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Embeds are shown inside other sites, so they carry no navigation.
export const Chrome = ({ children }: { children: ReactNode }) => (usePathname().startsWith("/embed/") ? null : children);
