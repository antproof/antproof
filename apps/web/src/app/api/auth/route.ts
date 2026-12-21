import { z } from "zod";
import { json, rateLimit, readBody, route } from "@/lib/http";
import { createNonce, currentUser, signIn, signOut } from "@/lib/session";

export const GET = route(async (request) => {
  rateLimit(request, "auth", 60);
  return new URL(request.url).searchParams.has("nonce") ? json({ nonce: await createNonce() }) : json({ address: await currentUser() });
});

export const POST = route(async (request) => {
  rateLimit(request, "auth", 60);
  const { message, signature } = await readBody(request, z.object({ message: z.string().max(2000), signature: z.string().regex(/^0x[0-9a-fA-F]+$/).max(4000).transform((v) => v as `0x${string}`) }));
  return json({ address: await signIn(message, signature) });
});

export const DELETE = route(async () => {
  await signOut();
  return json({ address: null });
});
