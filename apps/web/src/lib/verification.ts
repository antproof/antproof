import "server-only";
import { chains, type ChainId } from "@antproof/engine/client";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { getServer } from "./server";

const isVerified = unstable_cache(async (chainId: number, address: string): Promise<boolean> => {
  try {
    const response = await fetch(`${chains[chainId as ChainId].blockExplorers.default.apiUrl}/v2/smart-contracts/${address}`, { signal: AbortSignal.timeout(6000) });
    if (response.ok && z.object({ is_verified: z.boolean() }).safeParse(await response.json()).data?.is_verified) return true;
    const mirror = await fetch(`https://sourcify.dev/server/v2/contract/${chainId}/${address}`, { signal: AbortSignal.timeout(6000) });
    return mirror.ok && !!z.object({ match: z.string().nullable() }).safeParse(await mirror.json()).data?.match;
  } catch {
    return false;
  }
}, ["verification"], { revalidate: 300 });

// Reads the explorer, never our own database, so the label cannot drift from the public record.
export async function getVerification({ address, implementation }: { address: string; implementation: string | null }): Promise<boolean> {
  const { chainId } = getServer().deployment;
  const answers = await Promise.all([address, implementation].filter((a): a is string => !!a).map((a) => isVerified(chainId, a)));
  return answers.every(Boolean);
}
