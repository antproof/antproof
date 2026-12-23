import type { Abi, Address, Hex } from "viem";

export type Verdict = "PASS" | "FAIL" | "UNKNOWN" | "NOT_APPLICABLE" | "ERROR";
export type SourceStatus = "EXACT_MATCH" | "VERIFIED_UPGRADEABLE" | "MISMATCH" | "UNCHECKED" | "UNAVAILABLE" | "FAILED";
export type EvidenceKind = "source" | "bytecode" | "storage" | "call" | "event" | "simulation";

export type Evidence = { kind: EvidenceKind; label: string; value: string };

export type RuleResult = {
  id: string;
  title: string;
  verdict: Verdict;
  summary: string;
  evidence: Evidence[];
  limitation: string;
};

export type Actor = {
  address: Address;
  kind: "none" | "wallet" | "multisig" | "timelock" | "contract";
  threshold?: number;
  signers?: number;
  delaySeconds?: number;
  owner?: Actor;
};

export type ProxyKind = "none" | "transparent" | "uups" | "beacon" | "minimal" | "safe" | "diamond" | "custom";

export type RoleHolder = { role: Hex; name: string; holder: Address };

export type Inspection = {
  accountKind: "contract" | "proxy" | "wallet" | "delegated-wallet";
  runtimeHash: Hex;
  runtimeBytes: number;
  effectiveRuntimeHash: Hex;
  proxy: { kind: ProxyKind; implementation?: Address; admin?: Address; beacon?: Address; authority?: Actor };
  owner?: Actor;
  roles: { supported: boolean; complete: boolean; holders: RoleHolder[] };
  token?: { name: string; symbol: string; decimals: number; totalSupply: string };
  nft?: { standard: "ERC-721" | "ERC-1155"; name?: string; symbol?: string; totalSupply?: string };
};

export type SourceFile = { path: string; content: string };

export type SourceBundle = {
  provider: "blockscout" | "sourcify";
  contractName: string;
  contractPath: string;
  language: "Solidity" | "Vyper" | "Other";
  compilerVersion: string;
  input: StandardInput | null;
  constructorArgs: Hex;
  creationBytecode: Hex | null;
  sourceHash: Hex;
  abi: Abi;
};

export type StandardInput = {
  language: string;
  sources: Record<string, { content: string }>;
  settings: Record<string, unknown>;
};

export type SourceReport = {
  address: Address;
  status: SourceStatus;
  provider: string | null;
  contractName: string | null;
  compilerVersion: string | null;
  sourceHash: Hex | null;
  compiledRuntimeHash: Hex | null;
  deployedRuntimeHash: Hex;
  runtimeMatch: "exact" | "code" | "none" | "unchecked";
  creationMatch: "exact" | "code" | "none" | "unchecked";
  optimizer: string | null;
  evmVersion: string | null;
  note: string;
};

export type AnalysisResult = {
  schema: "antproof.result/1";
  analyzer: string;
  chainId: number;
  target: Address;
  block: { number: string; hash: Hex; timestamp: number };
  skill: { id: string; version: string; hash: Hex };
  inspection: Inspection;
  source: { status: SourceStatus; target: SourceReport; implementation: SourceReport | null };
  rules: RuleResult[];
};
