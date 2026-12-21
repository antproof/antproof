import type { Address, Hex } from "viem";
import { z } from "zod";
export * from "./abi.ts";

const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((v) => v as Address);

export const deploymentSchema = z.object({
  chainId: z.number(),
  startBlock: z.number(),
  timelockDelay: z.number(),
  contracts: z.record(z.enum(["registry", "recorder", "timelock"]), z.object({ name: z.string(), address, implementation: address.nullable(), txHash: z.string() })),
});
export type Deployment = z.infer<typeof deploymentSchema>;

export const PROOF_TYPES = {
  Proof: [
    { name: "submitter", type: "address" },
    { name: "target", type: "address" },
    { name: "targetChainId", type: "uint64" },
    { name: "inspectedBlock", type: "uint64" },
    { name: "skillKey", type: "bytes32" },
    { name: "skillHash", type: "bytes32" },
    { name: "analyzer", type: "bytes32" },
    { name: "sourceHash", type: "bytes32" },
    { name: "runtimeHash", type: "bytes32" },
    { name: "resultDigest", type: "bytes32" },
    { name: "verdicts", type: "uint40" },
    { name: "deadline", type: "uint64" },
  ],
} as const;

export const proofDomain = (chainId: number, recorder: Address) => ({ name: "AntProofRecorder", version: "1", chainId, verifyingContract: recorder }) as const;
export type ProofId = Hex;
