import { z } from "zod";
import { requestCheck } from "@/lib/checks";
import { json, rateLimit, readBody, route } from "@/lib/http";
import { addressInput, chainInput } from "@/lib/inputs";
import { latestChecks } from "@/lib/queries";

const body = z.object({ chainId: chainInput, address: addressInput, skill: z.string().default("token-core") });

export const POST = route(async (request) => {
  rateLimit(request, "check", 12);
  const { chainId, address, skill } = await readBody(request, body);
  const check = await requestCheck({ chainId, address, skillId: skill, origin: new URL(request.url).searchParams.get("from") === "web" ? "WEB" : "API" });
  return json({ ...check, url: `/check/${check.id}` }, { status: 202 });
}, { open: true });

export const GET = route(async (request) => {
  rateLimit(request, "read", 120);
  const query = z.object({ chainId: chainInput.optional(), address: addressInput.optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }).parse(Object.fromEntries(new URL(request.url).searchParams));
  return json({ checks: await latestChecks(query.limit, { ...(query.chainId ? { chainId: query.chainId } : {}), ...(query.address ? { address: query.address } : {}) }) });
}, { open: true });

export const OPTIONS = async () => new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST" } });
