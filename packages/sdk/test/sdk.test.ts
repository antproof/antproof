import { keccak256, stringToHex } from "viem";
import { expect, test } from "vitest";
import { AntproofError, createAntproof } from "../src/index.ts";

const reply = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

test("waits for a check to finish", async () => {
  const states = ["RUNNING", "DONE"];
  const seen: string[] = [];
  const sdk = createAntproof({ baseUrl: "https://example.test/", fetch: async (url, init) => {
    seen.push(`${init?.method ?? "GET"} ${url}`);
    return init?.method === "POST" ? reply({ id: "a" }, 202) : reply({ id: "a", status: states.shift() });
  } });
  expect((await sdk.check({ chainId: 4663, address: "0x1" })).status).toBe("DONE");
  expect(seen[0]).toBe("POST https://example.test/api/v1/checks");
});

test("surfaces API errors with their status", async () => {
  const sdk = createAntproof({ baseUrl: "https://example.test", fetch: async () => reply({ error: "No proof" }, 404) });
  await expect(sdk.getProof("0x1")).rejects.toEqual(new AntproofError(404, "No proof"));
});

test("rejects a digest that does not match the raw bytes", async () => {
  const raw = '{"a":1}';
  const sdk = createAntproof({ baseUrl: "https://example.test", fetch: async () => reply(raw) });
  expect(await sdk.verifyDigest("a", keccak256(stringToHex(raw)))).toBe(true);
  expect(await sdk.verifyDigest("a", keccak256(stringToHex(`${raw} `)))).toBe(false);
});
