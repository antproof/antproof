import { concat, keccak256, type Address, type Hex } from "viem";
import { codeHash, compareCode } from "./bytecode.ts";
import { compileSolidity, type CompileOutput } from "./compiler.ts";
import type { SourceBundle, SourceReport } from "./types.ts";

export type MatchResult = { report: SourceReport; output: CompileOutput | null; path: string | null };

export async function matchSource(address: Address, deployed: Hex, bundle: SourceBundle | null): Promise<MatchResult> {
  const base: SourceReport = {
    address,
    status: "UNAVAILABLE",
    provider: bundle?.provider ?? null,
    contractName: bundle?.contractName ?? null,
    compilerVersion: bundle?.compilerVersion ?? null,
    sourceHash: bundle?.sourceHash ?? null,
    compiledRuntimeHash: null,
    deployedRuntimeHash: codeHash(deployed),
    runtimeMatch: "unchecked",
    creationMatch: "unchecked",
    optimizer: null,
    evmVersion: null,
    note: "No published source was found for this address.",
  };
  if (!bundle) return { report: base, output: null, path: null };
  if (!bundle.input) return { report: { ...base, status: "UNCHECKED", note: `${bundle.language} source is published. This analyzer recompiles Solidity.` }, output: null, path: null };
  const { settings } = bundle.input;
  const optimizer = settings.optimizer as { enabled?: boolean; runs?: number } | undefined;
  base.optimizer = optimizer?.enabled ? `enabled, ${optimizer.runs ?? 200} runs` : "disabled";
  base.evmVersion = (settings.evmVersion as string | undefined) ?? "compiler default";
  let output: CompileOutput;
  try {
    output = await compileSolidity(bundle.compilerVersion, bundle.input);
  } catch (error) {
    return { report: { ...base, status: "FAILED", note: `Recompile did not finish: ${(error as Error).message.split("\n")[0]}` }, output: null, path: null };
  }
  const path = output.contracts?.[bundle.contractPath]?.[bundle.contractName]
    ? bundle.contractPath
    : Object.keys(output.contracts ?? {}).find((p) => output.contracts![p]![bundle.contractName]);
  const compiled = path ? output.contracts![path]![bundle.contractName] : undefined;
  const runtime = compiled?.evm?.deployedBytecode;
  if (!path || !runtime?.object) {
    const reason = output.errors?.find((e) => e.severity === "error")?.message ?? "the contract was not in the compiler output";
    return { report: { ...base, status: "FAILED", note: `Recompile failed: ${reason}` }, output: null, path: null };
  }
  const compiledRuntime = linkLibraries(runtime.object, deployed);
  const masked = Object.values(runtime.immutableReferences ?? {}).flat();
  if (LIBRARY_GUARD.test(compiledRuntime)) masked.push({ start: 1, length: 20 });
  const runtimeMatch = compareCode(compiledRuntime, deployed, masked);
  const creation = compiled?.evm?.bytecode?.object;
  const creationMatch = bundle.creationBytecode && creation ? compareCreation(linkLibraries(creation, bundle.creationBytecode), bundle.creationBytecode, bundle.constructorArgs) : "unchecked";
  return {
    report: {
      ...base,
      status: runtimeMatch === "none" ? "MISMATCH" : "EXACT_MATCH",
      compiledRuntimeHash: keccak256(compiledRuntime),
      runtimeMatch,
      creationMatch,
      note: {
        exact: "Recompiled source equals the deployed runtime byte for byte. Constructor-set immutables are masked on both sides.",
        code: "Recompiled source equals the deployed runtime. Only the compiler metadata trailer differs.",
        none: "Recompiled source does not equal the deployed runtime.",
      }[runtimeMatch],
    },
    output: runtimeMatch === "none" ? null : output,
    path,
  };
}

// A deployed library starts with PUSH20 <own address>, which the compiler leaves as zeros.
const LIBRARY_GUARD = /^0x73(00){20}3014/;

// solc leaves a 40-character placeholder for each external library; the chain holds the linked address.
export const linkLibraries = (object: string, onchain: Hex): Hex => `0x${object.replace(/__.{38}/g, (hole, at: number) => onchain.slice(at + 2, at + 42).padEnd(hole.length, "0"))}`;

function compareCreation(compiled: Hex, onchain: Hex, args: Hex): "exact" | "code" | "none" {
  for (const candidate of [compiled, concat([compiled, args])]) {
    const outcome = compareCode(candidate, onchain);
    if (outcome !== "none") return outcome;
  }
  const withoutArgs = args !== "0x" && onchain.endsWith(args.slice(2)) ? (onchain.slice(0, -(args.length - 2)) as Hex) : onchain;
  return compareCode(compiled, withoutArgs);
}
