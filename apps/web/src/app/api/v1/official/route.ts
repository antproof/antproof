import { json, route } from "@/lib/http";
import { env } from "@/lib/env";
import { getServer } from "@/lib/server";

export const GET = route(async () => {
  const { deployment } = getServer();
  return json({ ...deployment, token: env().TOKEN_ADDRESS ?? null });
}, { open: true });
