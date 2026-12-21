import type { AnalysisResult, Verdict } from "@antproof/engine/client";
import { expect, test } from "vitest";
import { z } from "zod";
import { HttpError, rateLimit, readBody, route } from "@/lib/http";
import { addressInput, chainInput } from "@/lib/inputs";
import { slipData } from "@/lib/slip-data";

const post = (body: string, ip = "1.1.1.1") => new Request("http://site.test/api", { method: "POST", body, headers: { "x-real-ip": ip } });

test("answers known errors with their status and hides unknown ones", async () => {
  const known = await route(async () => { throw new HttpError(409, "Busy"); })(post("{}"), {});
  expect([known.status, await known.json()]).toEqual([409, { error: "Busy" }]);
  const unknown = await route(async () => { throw new Error("password=hunter2"); })(post("{}"), {});
  expect(unknown.status).toBe(500);
  expect(await unknown.text()).not.toContain("hunter2");
});

test("rejects bad json, wrong shapes and oversized bodies", async () => {
  const handler = route(async (request) => Response.json(await readBody(request, z.object({ address: addressInput, chainId: chainInput }))));
  expect((await handler(post("{"), {})).status).toBe(400);
  expect((await handler(post(JSON.stringify({ address: "0x12", chainId: 1 })), {})).status).toBe(400);
  expect((await handler(post(JSON.stringify({ address: "a".repeat(600_000) })), {})).status).toBe(413);
  const good = await handler(post(JSON.stringify({ address: "0xcb87a61f711d1114dd3cc51264fe2fcb7d461bfc", chainId: "46630" })), {});
  expect(await good.json()).toEqual({ address: "0xcB87a61F711d1114dd3CC51264Fe2fCb7D461BFC", chainId: 46630 });
});

test("limits each address on its own", () => {
  for (let i = 0; i < 3; i++) rateLimit(post("", "2.2.2.2"), "t", 3);
  expect(() => rateLimit(post("", "2.2.2.2"), "t", 3)).toThrow("Too many requests");
  expect(() => rateLimit(post("", "3.3.3.3"), "t", 3)).not.toThrow();
});

test("shows fails first and leaves room for passes on the slip", () => {
  const verdicts: Verdict[] = ["PASS", "FAIL", "FAIL", "FAIL", "FAIL", "PASS", "UNKNOWN"];
  const result = { chainId: 4663, block: { number: "1" }, skill: { id: "s", version: "1" }, inspection: {}, source: { target: { contractName: "T" } }, rules: verdicts.map((verdict, i) => ({ id: String(i), title: "", verdict })) } as unknown as AnalysisResult;
  expect(slipData(result, "0x", false, 4).rules.map((r) => r.verdict)).toEqual(["FAIL", "FAIL", "PASS", "PASS"]);
});
