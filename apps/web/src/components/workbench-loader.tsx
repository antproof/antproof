"use client";
import dynamic from "next/dynamic";
import { Ant } from "./logo";

export const WorkbenchLoader = dynamic(() => import("./workbench"), { ssr: false, loading: () => <div className="panel grid h-[620px] place-items-center"><Ant className="size-12 text-accent" spin /></div> });
