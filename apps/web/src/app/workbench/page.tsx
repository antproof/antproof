import type { Metadata } from "next";
import { PageHead, Wrap } from "@/components/ui";
import { WorkbenchLoader } from "@/components/workbench-loader";

export const metadata: Metadata = { title: "Workbench", description: "Write, compile and deploy Solidity on Robinhood Chain, then check its rules." };

export default function WorkbenchPage() {
  return <Wrap><PageHead title="Write it. Ship it. Check it." note="The official solc 0.8.28 build runs inside your browser. Deploy from your wallet and the rule check starts on the address you just made." /><WorkbenchLoader /></Wrap>;
}
