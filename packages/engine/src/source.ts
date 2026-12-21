import { keccak256, stringToHex, type Abi, type Address, type Hex } from "viem";
import { z } from "zod";
import { canonicalJson } from "./digest.ts";
import { chains, type ChainId } from "./chains.ts";
import type { SourceBundle, StandardInput } from "./types.ts";

const hex = z.string().regex(/^0x[0-9a-fA-F]*$/).transform((v) => v as Hex);
const abiSchema = z.array(z.record(z.string(), z.unknown())).transform((v) => v as unknown as Abi);

const blockscoutSchema = z.object({
  is_verified: z.boolean().nullish(),
  name: z.string().nullish(),
  file_path: z.string().nullish(),
  language: z.string().nullish(),
  compiler_version: z.string().nullish(),
  compiler_settings: z.record(z.string(), z.unknown()).nullish(),
  optimization_enabled: z.boolean().nullish(),
  optimization_runs: z.number().nullish(),
  evm_version: z.string().nullish(),
  source_code: z.string().nullish(),
  additional_sources: z.array(z.object({ file_path: z.string(), source_code: z.string() })).nullish(),
  constructor_args: z.string().nullish(),
  creation_bytecode: z.string().nullish(),
  abi: abiSchema.nullish(),
});

const sourcifySchema = z.object({
  match: z.string().nullable(),
  compilation: z.object({ language: z.string(), compilerVersion: z.string(), name: z.string(), fullyQualifiedName: z.string() }),
  stdJsonInput: z.object({ language: z.string(), sources: z.record(z.string(), z.object({ content: z.string() })), settings: z.record(z.string(), z.unknown()) }),
  abi: abiSchema,
  creationBytecode: z.object({ onchainBytecode: hex.nullish(), transformationValues: z.object({ constructorArguments: hex.optional() }).nullish() }).nullish(),
});

async function getJson(url: string): Promise<unknown | null> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: "application/json" } });
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw new Error(`Source provider returned ${response.status}`);
  return response.json();
}

export const hashSources = (sources: StandardInput["sources"]): Hex => keccak256(stringToHex(canonicalJson(sources)));

async function fromBlockscout(chainId: ChainId, address: Address): Promise<SourceBundle | null> {
  const raw = await getJson(`${chains[chainId].blockExplorers.default.apiUrl}/v2/smart-contracts/${address}`);
  const parsed = blockscoutSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.is_verified || !parsed.data.source_code || !parsed.data.name) return null;
  const d = parsed.data;
  const language = /vyper/i.test(d.language ?? "") ? "Vyper" : /solidity/i.test(d.language ?? "") ? "Solidity" : "Other";
  const contractPath = d.file_path || `${d.name}.sol`;
  const sources = Object.fromEntries([[contractPath, { content: d.source_code! }], ...(d.additional_sources ?? []).map((s) => [s.file_path, { content: s.source_code }] as const)]);
  const legacy = { optimizer: { enabled: d.optimization_enabled ?? false, runs: d.optimization_runs ?? 200 }, ...(d.evm_version && d.evm_version !== "default" ? { evmVersion: d.evm_version } : {}) };
  return {
    provider: "blockscout",
    contractName: d.name!,
    contractPath,
    language,
    compilerVersion: d.compiler_version ?? "",
    input: language === "Solidity" ? { language: "Solidity", sources, settings: d.compiler_settings ?? legacy } : null,
    constructorArgs: toHex(d.constructor_args),
    creationBytecode: d.creation_bytecode ? toHex(d.creation_bytecode) : null,
    sourceHash: hashSources(sources),
    abi: d.abi ?? [],
  };
}

async function fromSourcify(chainId: ChainId, address: Address): Promise<SourceBundle | null> {
  const fields = "compilation,stdJsonInput,abi,creationBytecode";
  const raw = await getJson(`https://sourcify.dev/server/v2/contract/${chainId}/${address}?fields=${fields}`);
  const parsed = sourcifySchema.safeParse(raw);
  if (!parsed.success || !parsed.data.match) return null;
  const { compilation, stdJsonInput, abi, creationBytecode } = parsed.data;
  const language = compilation.language === "Solidity" ? "Solidity" : compilation.language === "Vyper" ? "Vyper" : "Other";
  return {
    provider: "sourcify",
    contractName: compilation.name,
    contractPath: compilation.fullyQualifiedName.slice(0, compilation.fullyQualifiedName.lastIndexOf(":")),
    language,
    compilerVersion: compilation.compilerVersion,
    input: language === "Solidity" ? stdJsonInput : null,
    constructorArgs: creationBytecode?.transformationValues?.constructorArguments ?? "0x",
    creationBytecode: creationBytecode?.onchainBytecode ?? null,
    sourceHash: hashSources(stdJsonInput.sources),
    abi,
  };
}

const toHex = (value: string | null | undefined): Hex => (value ? ((value.startsWith("0x") ? value : `0x${value}`) as Hex) : "0x");

export async function fetchSource(chainId: ChainId, address: Address): Promise<SourceBundle | null> {
  const providers = chainId === 46630 ? [fromBlockscout, fromSourcify] : [fromSourcify, fromBlockscout];
  let failure: unknown;
  for (const provider of providers) {
    try {
      const bundle = await provider(chainId, address);
      if (bundle) return bundle;
    } catch (error) {
      failure = error;
    }
  }
  if (failure) throw failure;
  return null;
}
