import { compareChecks, getCheck } from "@/lib/checks";
import { HttpError, json, rateLimit, route } from "@/lib/http";
import { uuidInput } from "@/lib/inputs";

export const GET = route(async (request) => {
  rateLimit(request, "read", 120);
  const params = new URL(request.url).searchParams;
  const [before, after] = await Promise.all([getCheck(uuidInput.parse(params.get("before"))), getCheck(uuidInput.parse(params.get("after")))]);
  if (!before.result || !after.result) throw new HttpError(409, "Both checks must be finished.");
  if (before.address !== after.address || before.chainId !== after.chainId) throw new HttpError(400, "Both checks must be for the same contract.");
  return json({ before: before.id, after: after.id, changes: compareChecks(before.result, after.result) });
}, { open: true });
