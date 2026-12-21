import { z } from "zod";
import { json, rateLimit, readBody, route } from "@/lib/http";
import { addressInput, CATEGORIES, chainInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";
import { requireUser } from "@/lib/session";

const text = (max: number) => z.string().trim().min(3).max(max).regex(/^[^<>]*$/, "Remove angle brackets.");
const body = z.object({
  chainId: chainInput,
  address: addressInput,
  name: text(60),
  category: z.enum(CATEGORIES),
  description: text(280),
  website: z.url({ protocol: /^https$/ }).max(200).optional().or(z.literal("").transform(() => undefined)),
});

export const GET = route(async (request) => {
  rateLimit(request, "read", 120);
  return json({ listings: await getServer().db.listing.findMany({ where: { status: "LISTED" }, orderBy: { createdAt: "desc" }, take: 100 }) });
}, { open: true });

export const POST = route(async (request) => {
  rateLimit(request, "listing", 6);
  const submitter = await requireUser();
  const input = await readBody(request, body);
  const { db } = getServer();
  const key = { chainId_address: { chainId: input.chainId, address: input.address } };
  const existing = await db.listing.findUnique({ where: key });
  if (existing && existing.status !== "REJECTED") return json({ error: "This contract is already in the directory." }, { status: 409 });
  const data = { ...input, submitter, status: "PENDING" as const, reason: null, analysisId: null };
  const listing = await db.listing.upsert({ where: key, create: data, update: data });
  return json(listing, { status: 202 });
});
