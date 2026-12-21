import { ogImage, OG_SIZE } from "@/lib/og";

export const dynamic = "force-dynamic";
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "ANTPROOF: check the rules, record the proof";
export default function Image() {
  return ogImage({ title: "Check the rules. Record the proof.", line: "Rule checks with evidence for contracts on Robinhood Chain" });
}
