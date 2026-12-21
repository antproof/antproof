"use client";
import { toProofStruct, type AnalysisResult } from "@antproof/engine/client";
import { antProofRecorderAbi } from "@antproof/protocol";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useCallback, useState } from "react";
import type { Hex } from "viem";
import { useAccount, usePublicClient, useSwitchChain, useWriteContract } from "wagmi";
import { api, post } from "@/lib/client-api";
import { useSite } from "./providers";

type Stage = "idle" | "signing" | "wallet" | "mining" | "indexing" | "done";
export const STAGE_LABEL: Record<Stage, string> = { idle: "Record onchain", signing: "Preparing proof", wallet: "Confirm in wallet", mining: "Waiting for block", indexing: "Reading event", done: "Recorded" };

type Struct = ReturnType<typeof toProofStruct>;
type Attestation = { proof: Omit<Struct, "targetChainId" | "inspectedBlock"> & { targetChainId: string; inspectedBlock: string }; deadline: string; signature: Hex };

export function walletError(error: unknown): string {
  const { shortMessage, message = "" } = error as { shortMessage?: string; message?: string };
  if (/reject|denied/i.test(message)) return "You closed the wallet request. Press the button to try again.";
  if (/insufficient funds/i.test(message)) return "This wallet needs a little ETH on this network to pay gas.";
  if (/AlreadyRecorded/.test(message)) return "This exact result is already recorded onchain.";
  return shortMessage ?? message;
}

export function useRecord() {
  const site = useSite();
  const { address, chainId } = useAccount();
  const { openConnectModal } = useConnectModal();
  const client = usePublicClient();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const [stage, setStage] = useState<Stage>("idle");
  const [error, setError] = useState<string | null>(null);

  const send = useCallback(async (build: () => Promise<Hex>): Promise<string | null> => {
    if (!address) {
      openConnectModal?.();
      return null;
    }
    setError(null);
    try {
      if (chainId !== site.chainId) await switchChainAsync({ chainId: site.chainId });
      const hash = await build();
      setStage("mining");
      const receipt = await client!.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The transaction reverted.");
      setStage("indexing");
      return hash;
    } catch (cause) {
      setError(walletError(cause));
      setStage("idle");
      return null;
    }
  }, [address, chainId, client, openConnectModal, site.chainId, switchChainAsync]);

  // Waits for the indexer so the proof page has data when it opens.
  const indexed = useCallback(async (hash: string): Promise<string> => {
    for (let i = 0; i < 40; i++) {
      const proof = await api<{ id: string }>(`/api/v1/proofs/${hash}`).catch(() => null);
      if (proof) {
        setStage("done");
        return proof.id;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    setStage("done");
    return hash;
  }, []);

  const recordOfficial = useCallback(async (checkId: string) => {
    const hash = await send(async () => {
      setStage("signing");
      const { proof, deadline, signature } = await post<Attestation>(`/api/checks/${checkId}/attest`, { submitter: address });
      const args = [{ ...proof, targetChainId: BigInt(proof.targetChainId), inspectedBlock: BigInt(proof.inspectedBlock) }, BigInt(deadline), signature] as const;
      const call = { address: site.recorder, abi: antProofRecorderAbi, functionName: "recordOfficial", args, account: address } as const;
      await client!.simulateContract(call);
      setStage("wallet");
      return writeContractAsync(call);
    });
    return hash && indexed(hash);
  }, [address, client, indexed, send, site.recorder, writeContractAsync]);

  const recordCommunity = useCallback(async (result: AnalysisResult, skillKey: Hex) => {
    const hash = await send(async () => {
      const call = { address: site.recorder, abi: antProofRecorderAbi, functionName: "recordCommunity", args: [toProofStruct(result, skillKey)], account: address } as const;
      await client!.simulateContract(call);
      setStage("wallet");
      return writeContractAsync(call);
    });
    return hash && indexed(hash);
  }, [address, client, indexed, send, site.recorder, writeContractAsync]);

  const recordReceipt = useCallback(async (inputHash: Hex, outputHash: Hex, tool: Hex) => {
    const hash = await send(async () => {
      setStage("wallet");
      return writeContractAsync({ address: site.recorder, abi: antProofRecorderAbi, functionName: "recordReceipt", args: [inputHash, outputHash, tool] });
    });
    if (hash) setStage("done");
    return hash;
  }, [send, site.recorder, writeContractAsync]);

  return { stage, error, busy: !["idle", "done"].includes(stage), recordOfficial, recordCommunity, recordReceipt };
}
