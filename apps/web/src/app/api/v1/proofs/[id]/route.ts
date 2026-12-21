import { findProof } from "@/lib/checks";
import { HttpError, json, rateLimit, route } from "@/lib/http";
import { hashInput } from "@/lib/inputs";

export const GET = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  rateLimit(request, "read", 120);
  const proof = await findProof(hashInput.parse((await params).id));
  if (!proof) throw new HttpError(404, "No proof has this id or transaction hash.");
  return json(proof);
}, { open: true });
