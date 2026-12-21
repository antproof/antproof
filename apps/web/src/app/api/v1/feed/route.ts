import { json, rateLimit, route } from "@/lib/http";
import { getFeed } from "@/lib/queries";

export const GET = route(async (request) => {
  rateLimit(request, "poll", 240);
  return json({ items: await getFeed() });
}, { open: true });
