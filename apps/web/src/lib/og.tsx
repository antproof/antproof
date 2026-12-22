import "server-only";
import type { AnalysisResult } from "@antproof/engine/client";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { VERDICT_LABEL } from "./format";
import { ANT_PATH, LINK_PATH, LOGO_BOX } from "./logo";
import { slipData } from "./slip-data";

export const OG_SIZE = { width: 1200, height: 630 };
const font = (file: string) => readFile(join(process.cwd(), "assets", file));
const mark = `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_BOX}"><path fill="#f3e9db" fill-rule="evenodd" d="${LINK_PATH}"/><path fill="#17130f" d="${ANT_PATH}"/></svg>`).toString("base64")}`;
const dots = `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><pattern id="p" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="3.1" fill="#b8532c"/></pattern></defs><rect width="1200" height="630" fill="url(#p)"/></svg>`).toString("base64")}`;
const INK = { PASS: "#146350", FAIL: "#a82c17", UNKNOWN: "#574d42", NOT_APPLICABLE: "#71665a", ERROR: "#574d42" } as const;

export async function ogImage({ title, line, check }: { title: string; line: string; check?: { result: AnalysisResult; digest: string; recorded: boolean } }) {
  const [bold, regular, mono] = await Promise.all([font("bricolage-grotesque-latin-600-normal.woff"), font("bricolage-grotesque-latin-400-normal.woff"), font("geist-mono-latin-400-normal.woff")]);
  const slip = check && slipData(check.result, check.digest, check.recorded, 6);
  const bars = check?.digest.slice(2).split("").map((c) => parseInt(c, 16)) ?? [];
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#d66f47", color: "#fff", fontFamily: "Head", position: "relative" }}>
      <img src={dots} width={1200} height={630} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 56, width: slip ? 720 : 1200 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34, fontWeight: 600 }}><img src={mark} width={92} height={60} alt="" />ANTPROOF</div>
        <div style={{ display: "flex", flexDirection: "column" }}><div style={{ fontSize: title.length > 18 ? 84 : 104, fontWeight: 600, lineHeight: 0.98, letterSpacing: -3 }}>{title}</div><div style={{ fontSize: 32, marginTop: 24, maxWidth: slip ? 560 : 900, lineHeight: 1.3 }}>{line}</div></div>
      </div>
      {slip && (
        <div style={{ position: "absolute", right: 56, top: 48, bottom: 0, width: 400, background: "#fffdf8", color: "#17130f", display: "flex", flexDirection: "column", padding: 30 }}>
          <div style={{ fontSize: 40, fontWeight: 600 }}>{slip.title.slice(0, 14)}</div>
          <div style={{ fontFamily: "Mono", fontSize: 17, color: "#71665a", marginTop: 4 }}>{`${check.result.skill.id}@${check.result.skill.version}`}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 20, paddingTop: 12, borderTop: "2px dashed #cfc5b8" }}>{slip.rules.map((r) => <div key={r.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 20, padding: "8px 0" }}><span>{r.title.length > 26 ? `${r.title.slice(0, 25)}…` : r.title}</span><span style={{ color: INK[r.verdict], fontWeight: 600 }}>{VERDICT_LABEL[r.verdict]}</span></div>)}</div>
          <div style={{ fontFamily: "Mono", fontSize: 17, color: "#574d42", marginTop: 14 }}>{`Block ${slip.block}`}</div>
          <div style={{ display: "flex", height: 70, marginTop: 16 }}>{bars.map((n, i) => <div key={i} style={{ width: 1 + (n & 3), marginRight: 1 + (n >> 2), height: 70, background: "#17130f" }} />)}</div>
        </div>
      )}
    </div>,
    { ...OG_SIZE, fonts: [{ name: "Head", data: bold, weight: 600 }, { name: "Head", data: regular, weight: 400 }, { name: "Mono", data: mono, weight: 400 }] },
  );
}
