import { z } from "zod";
import { attestCheck } from "@/lib/checks";
import { json, rateLimit, readBody, route } from "@/lib/http";
import { addressInput, uuidInput } from "@/lib/inputs";

export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  rateLimit(request, "attest", 20);
  const { submitter } = await readBody(request, z.object({ submitter: addressInput }));
  return json(await attestCheck(uuidInput.parse((await params).id), submitter));
});
