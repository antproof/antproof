import { canonicalJson } from "@antproof/engine/client";
import { getCheck } from "@/lib/checks";
import { HttpError, rateLimit, route } from "@/lib/http";
import { uuidInput } from "@/lib/inputs";

// Returns the exact bytes whose keccak256 is the result digest.
export const GET = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  rateLimit(request, "read", 120);
  const check = await getCheck(uuidInput.parse((await params).id));
  if (!check.result) throw new HttpError(409, "The check has not finished.");
  return new Response(canonicalJson(check.result), { headers: { "content-type": "application/json", "x-antproof-digest": check.digest ?? "" } });
}, { open: true });
