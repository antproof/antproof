import { chains, type ChainId } from "@antproof/engine/client";
import { z } from "zod";
import { HttpError, json, rateLimit, readBody, route } from "@/lib/http";
import { addressInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";

const body = z.object({
  address: addressInput,
  contractName: z.string().regex(/^Contract\.sol:[A-Za-z_$][\w$]{0,99}$/),
  compilerVersion: z.string().regex(/^v0\.8\.\d+\+commit\.[0-9a-f]{8}$/),
  input: z.object({ language: z.literal("Solidity"), sources: z.record(z.string(), z.object({ content: z.string() })), settings: z.record(z.string(), z.unknown()) }),
});

// Sends workbench source to the explorer of this deployment's network.
export const POST = route(async (request) => {
  rateLimit(request, "publish", 6);
  const { address, contractName, compilerVersion, input } = await readBody(request, body);
  const form = new FormData();
  form.set("compiler_version", compilerVersion);
  form.set("contract_name", contractName);
  form.set("autodetect_constructor_args", "true");
  form.set("license_type", "mit");
  form.set("files[0]", new Blob([JSON.stringify(input)], { type: "application/json" }), "input.json");
  const base = chains[getServer().deployment.chainId as ChainId].blockExplorers.default.apiUrl;
  const response = await fetch(`${base}/v2/smart-contracts/${address}/verification/via/standard-input`, { method: "POST", body: form, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!response?.ok) throw new HttpError(502, "The explorer did not accept the source. Try again shortly.");
  return json({ ok: true }, { status: 202 });
});
