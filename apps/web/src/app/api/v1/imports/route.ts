import { z } from "zod";
import { json, rateLimit, readBody, route } from "@/lib/http";
import { addressInput, chainInput, uuidInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";

const body = z.object({
  chainId: chainInput,
  address: addressInput,
  repository: z.string().trim().transform((v) => v.replace(/^https:\/\/github\.com\//, "").replace(/(\.git)?\/?$/, "")).pipe(z.string().regex(/^[\w.-]{1,39}\/[\w.-]{1,100}$/, "Enter a repository as owner/name.")),
  commit: z.string().trim().toLowerCase().regex(/^[0-9a-f]{40}$/, "Enter the full 40-character commit hash."),
});

export const POST = route(async (request) => {
  rateLimit(request, "import", 6);
  const job = await getServer().db.sourceImport.create({ data: await readBody(request, body) });
  return json({ id: job.id, status: job.status }, { status: 202 });
}, { open: true });

export const GET = route(async (request) => {
  rateLimit(request, "poll", 240);
  const id = uuidInput.parse(new URL(request.url).searchParams.get("id"));
  return json({ import: await getServer().db.sourceImport.findUnique({ where: { id } }) });
}, { open: true });
