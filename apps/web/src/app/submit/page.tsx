import type { Metadata } from "next";
import { CommunitySubmit } from "@/components/community-submit";
import { PageHead, Wrap } from "@/components/ui";

export const metadata: Metadata = { title: "Submit a proof", description: "Record a result from your own analyzer run as a community proof." };

export default async function Submit({ searchParams }: { searchParams: Promise<{ proof?: string }> }) {
  return <Wrap><PageHead title="Bring your own result" note="Ran the analyzer yourself? Paste the result JSON. The digest goes onchain under a community label, and an independent run compares every verdict." /><CommunitySubmit proofId={(await searchParams).proof} /></Wrap>;
}
