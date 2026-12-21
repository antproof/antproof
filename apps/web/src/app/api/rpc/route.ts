import { z } from "zod";
import { env } from "@/lib/env";
import { json, rateLimit, readBody, route } from "@/lib/http";
import { getServer } from "@/lib/server";

const READS = ["eth_chainId", "eth_blockNumber", "eth_call", "eth_estimateGas", "eth_gasPrice", "eth_feeHistory", "eth_maxPriorityFeePerGas", "eth_getBalance", "eth_getBlockByNumber", "eth_getCode", "eth_getTransactionByHash", "eth_getTransactionCount", "eth_getTransactionReceipt"] as const;
const call = z.object({ jsonrpc: z.literal("2.0"), id: z.union([z.number(), z.string()]), method: z.enum(READS), params: z.array(z.unknown()).default([]) });

// Read-only relay, so the browser never needs the node URL.
export const POST = route(async (request) => {
  rateLimit(request, "rpc", 300);
  const body = await readBody(request, z.union([call, z.array(call).max(20)]));
  const response = await fetch(env().RPC_URL ?? getServer().client.chain!.rpcUrls.default.http[0]!, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  return json(await response.json(), { status: response.ok ? 200 : 502 });
});
