"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createSiweMessage } from "viem/siwe";
import { useAccount, useSignMessage } from "wagmi";
import { api, post } from "@/lib/client-api";
import { useSite } from "./providers";
import { walletError } from "./use-record";

type Session = { address: string | null };

export function useSession() {
  const { address } = useAccount();
  const { chainId, publicUrl } = useSite();
  const { signMessageAsync } = useSignMessage();
  const cache = useQueryClient();
  const { data } = useQuery({ queryKey: ["session"], queryFn: () => api<Session>("/api/auth") });
  const signIn = useMutation({
    mutationFn: async () => {
      const { nonce } = await api<{ nonce: string }>("/api/auth?nonce");
      const message = createSiweMessage({ address: address!, chainId, nonce, version: "1", uri: publicUrl, domain: new URL(publicUrl).host, statement: "Sign in to ANTPROOF. This costs no gas.", issuedAt: new Date() });
      return post<Session>("/api/auth", { message, signature: await signMessageAsync({ message }) });
    },
    onSuccess: (session) => cache.setQueryData(["session"], session),
  });
  return { signedIn: !!address && data?.address === address, connected: !!address, signIn: () => signIn.mutate(), signing: signIn.isPending, error: signIn.error ? walletError(signIn.error) : null };
}
