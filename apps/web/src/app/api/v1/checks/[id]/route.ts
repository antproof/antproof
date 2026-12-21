import { getCheck } from "@/lib/checks";
import { json, rateLimit, route } from "@/lib/http";
import { uuidInput } from "@/lib/inputs";

export const GET = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  rateLimit(request, "poll", 240);
  return json(await getCheck(uuidInput.parse((await params).id)));
}, { open: true });
