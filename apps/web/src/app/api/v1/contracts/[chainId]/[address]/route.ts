import { json, rateLimit, route } from "@/lib/http";
import { addressInput, chainInput } from "@/lib/inputs";
import { getContract } from "@/lib/queries";

export const GET = route<{ params: Promise<{ chainId: string; address: string }> }>(async (request, { params }) => {
  rateLimit(request, "read", 120);
  const { chainId, address } = await params;
  return json(await getContract(chainInput.parse(chainId), addressInput.parse(address)));
}, { open: true });
