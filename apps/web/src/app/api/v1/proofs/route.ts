import { z } from "zod";
import { json, rateLimit, route } from "@/lib/http";
import { addressInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";

export const GET = route(async (request) => {
  rateLimit(request, "read", 120);
  const q = z.object({ address: addressInput.optional(), label: z.enum(["OFFICIAL", "COMMUNITY"]).optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }).parse(Object.fromEntries(new URL(request.url).searchParams));
  const proofs = await getServer().db.proof.findMany({ where: { ...(q.address ? { target: q.address } : {}), ...(q.label ? { label: q.label } : {}) }, orderBy: { recordedAt: "desc" }, take: q.limit });
  return json({ proofs });
}, { open: true });
