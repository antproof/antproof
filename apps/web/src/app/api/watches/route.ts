import { randomBytes } from "node:crypto";
import { findSkill } from "@antproof/engine/skills";
import { z } from "zod";
import { HttpError, json, rateLimit, readBody, route } from "@/lib/http";
import { addressInput, chainInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";
import { requireUser } from "@/lib/session";

const MAX_WATCHES = 20;
const body = z.object({
  chainId: chainInput,
  address: addressInput,
  skillId: z.string().refine((id) => !!findSkill(id), "Unknown skill."),
  intervalMinutes: z.coerce.number().int().refine((n) => [60, 360, 1440].includes(n), "Choose 1, 6 or 24 hours."),
  webhookUrl: z.url({ protocol: /^https$/, error: "Webhook URLs must start with https://" }).max(300).optional().or(z.literal("").transform(() => undefined)),
});

export const GET = route(async (request) => {
  rateLimit(request, "read", 120);
  const owner = await requireUser();
  const watches = await getServer().db.watch.findMany({ where: { owner }, orderBy: { createdAt: "desc" }, include: { deliveries: { orderBy: { createdAt: "desc" }, take: 5 } } });
  return json({ watches });
});

export const POST = route(async (request) => {
  rateLimit(request, "watch", 20);
  const owner = await requireUser();
  const input = await readBody(request, body);
  const { db } = getServer();
  if ((await db.watch.count({ where: { owner } })) >= MAX_WATCHES) throw new HttpError(409, `A wallet can hold ${MAX_WATCHES} watches.`);
  const key = { owner_chainId_address_skillId: { owner, chainId: input.chainId, address: input.address, skillId: input.skillId } };
  const change = { intervalMinutes: input.intervalMinutes, webhookUrl: input.webhookUrl ?? null, active: true };
  const watch = await db.watch.upsert({ where: key, create: { ...input, owner, webhookSecret: randomBytes(24).toString("hex") }, update: change });
  return json(watch, { status: 201 });
});
