import { z } from "zod";

const optionalUrl = z.url().optional().or(z.literal("").transform(() => undefined));

const schema = z.object({
  DATABASE_URL: z.string().startsWith("postgresql://"),
  APP_CHAIN_ID: z.coerce.number().refine((id) => id === 46630 || id === 4663, "APP_CHAIN_ID must be 46630 or 4663").transform((id) => id as 46630 | 4663),
  RPC_URL: optionalUrl,
  TARGET_RPC_URL_46630: optionalUrl,
  TARGET_RPC_URL_4663: optionalUrl,
  DEPLOYMENT_FILE: z.string().min(1),
  PUBLIC_URL: z.url(),
  ANALYSIS_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(2),
});

export const env = schema.parse(process.env);
