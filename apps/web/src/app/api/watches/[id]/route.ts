import { HttpError, json, rateLimit, route } from "@/lib/http";
import { uuidInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";
import { requireUser } from "@/lib/session";

type Context = { params: Promise<{ id: string }> };

export const DELETE = route<Context>(async (_request, { params }) => {
  const { count } = await getServer().db.watch.deleteMany({ where: { id: uuidInput.parse((await params).id), owner: await requireUser() } });
  if (!count) throw new HttpError(404, "Unknown watch.");
  return json({ ok: true });
});

// Queues a signed test event so the owner can check the receiving end.
export const POST = route<Context>(async (request, { params }) => {
  rateLimit(request, "watch", 20);
  const { db } = getServer();
  const watch = await db.watch.findFirst({ where: { id: uuidInput.parse((await params).id), owner: await requireUser() } });
  if (!watch?.webhookUrl) throw new HttpError(404, "This watch has no webhook.");
  await db.delivery.create({ data: { watchId: watch.id, event: "webhook.test", payload: { event: "webhook.test", chainId: watch.chainId, address: watch.address } } });
  return json({ ok: true }, { status: 202 });
});
