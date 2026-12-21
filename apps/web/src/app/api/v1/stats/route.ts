import { json, rateLimit, route } from "@/lib/http";
import { getStats } from "@/lib/queries";

export const GET = route(async (request) => {
  rateLimit(request, "read", 120);
  return json(await getStats());
}, { open: true });
