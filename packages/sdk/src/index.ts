import { keccak256, stringToHex } from "viem";

export type Verdict = "PASS" | "FAIL" | "UNKNOWN" | "NOT_APPLICABLE" | "ERROR";
export type Rule = { id: string; title: string; verdict: Verdict; summary: string; limitation: string; evidence: { kind: string; label: string; value: string }[] };
export type Check = {
  id: string;
  chainId: number;
  address: string;
  skillId: string;
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  error: string | null;
  digest: `0x${string}` | null;
  result: { rules: Rule[]; block: { number: string }; source: { status: string } } | null;
};
export type Proof = { id: string; label: "OFFICIAL" | "COMMUNITY"; target: string; targetChainId: number; resultDigest: `0x${string}`; txHash: string; blockNumber: string; analysisId: string | null };
export type Change = { field: string; before: string; after: string };
type Target = { chainId: number; address: string };

export class AntproofError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "AntproofError";
    this.status = status;
  }
}

export function createAntproof({ baseUrl, fetch: send = globalThis.fetch }: { baseUrl: string; fetch?: typeof fetch }) {
  const root = `${baseUrl.replace(/\/$/, "")}/api/v1`;
  const call = async (path: string, init?: RequestInit): Promise<Response> => {
    const response = await send(`${root}${path}`, init);
    if (response.ok) return response;
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new AntproofError(response.status, body?.error ?? `Request failed with ${response.status}`);
  };
  const get = async <T>(path: string): Promise<T> => (await (await call(path)).json()) as T;

  const getCheck = (id: string) => get<Check>(`/checks/${id}`);

  async function check({ skill = "token-core", timeoutMs = 120_000, ...target }: Target & { skill?: string; timeoutMs?: number }): Promise<Check> {
    const started = (await (await call("/checks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...target, skill }) })).json()) as { id: string };
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const current = await getCheck(started.id);
      if (current.status === "DONE") return current;
      if (current.status === "FAILED") throw new AntproofError(422, current.error ?? "The check failed");
      if (Date.now() > deadline) throw new AntproofError(408, `Check ${started.id} is still running`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  return {
    check,
    getCheck,
    getProof: (idOrTxHash: string) => get<Proof>(`/proofs/${idOrTxHash}`),
    listProofs: async (filter: { address?: string; label?: Proof["label"]; limit?: number } = {}) => (await get<{ proofs: Proof[] }>(`/proofs?${new URLSearchParams(Object.entries(filter).map(([k, v]) => [k, String(v)]))}`)).proofs,
    compare: async (before: string, after: string) => (await get<{ changes: Change[] }>(`/compare?before=${before}&after=${after}`)).changes,
    /** Hashes the raw result bytes and compares them with a digest, such as the one read from AntProofRecorder. */
    verifyDigest: async (checkId: string, digest: string): Promise<boolean> => keccak256(stringToHex(await (await call(`/checks/${checkId}/result`)).text())) === digest.toLowerCase(),
  };
}
