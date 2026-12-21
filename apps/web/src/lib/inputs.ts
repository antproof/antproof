import { getAddress, isAddress } from "viem";
import { z } from "zod";

export const addressInput = z.string().trim().refine((v) => isAddress(v, { strict: false }), "Enter a full contract address: 0x and 40 characters.").transform((v) => getAddress(v));
export const chainInput = z.coerce.number().refine((id) => id === 46630 || id === 4663, "Choose Robinhood Chain Mainnet or Testnet.").transform((id) => id as 46630 | 4663);
export const hashInput = z.string().trim().regex(/^0x[0-9a-fA-F]{64}$/, "Enter a full 32-byte hash.").transform((v) => v.toLowerCase() as `0x${string}`);
export const uuidInput = z.uuid("Unknown check id.");
export const CATEGORIES = ["Token", "DeFi", "Infrastructure", "NFT", "Tooling"] as const;
