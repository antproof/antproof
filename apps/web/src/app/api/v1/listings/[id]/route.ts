import { HttpError, json, rateLimit, route } from "@/lib/http";
import { uuidInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";

export const GET = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  rateLimit(request, "poll", 240);
  const listing = await getServer().db.listing.findUnique({ where: { id: uuidInput.parse((await params).id) } });
  if (!listing) throw new HttpError(404, "Unknown listing.");
  return json(listing);
});
