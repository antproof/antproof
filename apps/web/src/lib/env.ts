import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().startsWith("postgresql://"),
  APP_CHAIN_ID: z.coerce.number().refine((id) => id === 46630 || id === 4663).transform((id) => id as 46630 | 4663),
  RPC_URL: z.url().optional().or(z.literal("").transform(() => undefined)),
  DEPLOYMENT_FILE: z.string().min(1),
  PUBLIC_URL: z.url(),
  SESSION_SECRET: z.string().min(32),
  ATTESTER_PRIVATE_KEY: z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((v) => v as `0x${string}`),
  TESTNET_URL: z.url().optional().or(z.literal("").transform(() => undefined)),
  MAINNET_URL: z.url().optional().or(z.literal("").transform(() => undefined)),
  TOKEN_ADDRESS: z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional().or(z.literal("").transform(() => undefined)),
});

let parsed: z.infer<typeof schema> | undefined;
export const env = () => (parsed ??= schema.parse(process.env));
