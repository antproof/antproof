import { json, rateLimit, route } from "@/lib/http";
import { chainInput } from "@/lib/inputs";
import { getNetwork } from "@/lib/queries";

export const GET = route(async (request) => {
  rateLimit(request, "read", 120);
  const chainId = chainInput.parse(new URL(request.url).searchParams.get("chainId"));
  return json({ chainId, samples: await getNetwork(chainId) });
}, { open: true });
