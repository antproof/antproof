import { BaseError, HttpRequestError, RpcRequestError, TimeoutError, getAddress, isAddressEqual, keccak256, parseAbi, size, slice, stringToHex, zeroAddress, zeroHash, type Address, type Hex, type PublicClient } from "viem";
import { codeHash, minimalProxyTarget, readBytecode, type BytecodeFacts } from "./bytecode.ts";
import type { Actor, Inspection, ProxyKind, RoleHolder } from "./types.ts";

export const SLOTS = {
  implementation: "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc",
  admin: "0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103",
  beacon: "0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50",
  legacyImplementation: "0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3",
  proxiable: "0xc5f16f0fcc639fa48a6947836d9850f504798523bf8c9a3a87d5876cf622bcf7",
} as const;

export const SELECTOR = {
  owner: "0x8da5cb5b",
  getThreshold: "0xe75235b8",
  getMinDelay: "0xf27a0c92",
  hasRole: "0x91d14854",
  upgradeTo: "0x3659cfe6",
  upgradeToAndCall: "0x4f1ef286",
  facets: "0x7a0ed627",
} as const;

const abi = parseAbi([
  "function owner() view returns (address)",
  "function getThreshold() view returns (uint256)",
  "function getOwners() view returns (address[])",
  "function getMinDelay() view returns (uint256)",
  "function implementation() view returns (address)",
  "function hasRole(bytes32,address) view returns (bool)",
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender)",
  "function supportsInterface(bytes4) view returns (bool)",
]);

const LOG_WINDOW = 9_999_999n;
const KNOWN_ROLES = ["MINTER_ROLE", "BURNER_ROLE", "PAUSER_ROLE", "UPGRADER_ROLE", "ADMIN_ROLE", "OPERATOR_ROLE", "MANAGER_ROLE", "PUBLISHER_ROLE", "ATTESTER_ROLE", "PROPOSER_ROLE", "EXECUTOR_ROLE", "CANCELLER_ROLE", "BLACKLISTER_ROLE", "RESCUER_ROLE"];
const ROLE_NAMES = new Map<string, string>([[zeroHash, "DEFAULT_ADMIN_ROLE"], ...KNOWN_ROLES.map((name) => [keccak256(stringToHex(name)), name] as [string, string])]);

export type ChainView = {
  client: PublicClient;
  blockNumber: bigint;
  code(address: Address): Promise<Hex>;
  slot(address: Address, slot: Hex): Promise<Hex>;
  read<T>(address: Address, functionName: string, args?: readonly unknown[]): Promise<T | null>;
};

const EXECUTION_FAILURE = /revert|invalid opcode|invalid jump|out of gas|stack (under|over)flow/i;

// Only a proven execution failure counts as "function absent". viem reports some RPC faults as reverts.
export function isTransportFailure(error: unknown): boolean {
  if (!(error instanceof BaseError)) return true;
  if (error.walk((e) => e instanceof HttpRequestError || e instanceof TimeoutError)) return true;
  const rpc = error.walk((e) => e instanceof RpcRequestError) as RpcRequestError | null;
  return rpc !== null && !EXECUTION_FAILURE.test(rpc.details);
}

export function viewAt(client: PublicClient, blockNumber: bigint): ChainView {
  const codes = new Map<string, Promise<Hex>>();
  return {
    client,
    blockNumber,
    code(address) {
      const key = address.toLowerCase();
      if (!codes.has(key)) codes.set(key, client.getCode({ address, blockNumber }).then((c) => c ?? "0x"));
      return codes.get(key)!;
    },
    slot: async (address, slot) => (await client.getStorageAt({ address, slot, blockNumber })) ?? zeroHash,
    async read<T>(address: Address, functionName: string, args: readonly unknown[] = []) {
      try {
        return (await client.readContract({ address, abi, functionName, args, blockNumber } as never)) as T;
      } catch (error) {
        // A revert or empty answer means the function is absent. A transport failure must not look like that.
        if (isTransportFailure(error)) throw error;
        return null;
      }
    },
  };
}

const slotAddress = (value: Hex): Address | null => {
  if (size(value) !== 32 || BigInt(value) === 0n || BigInt(slice(value, 0, 12)) !== 0n) return null;
  return getAddress(slice(value, 12));
};

export async function classifyActor(view: ChainView, address: Address | null, depth = 0): Promise<Actor> {
  if (!address || isAddressEqual(address, zeroAddress) || address.toLowerCase() === "0x000000000000000000000000000000000000dead") return { address: address ?? zeroAddress, kind: "none" };
  const code = await view.code(address);
  if (code === "0x" || code.startsWith("0xef0100")) return { address, kind: "wallet" };
  const [threshold, signers, delay] = await Promise.all([view.read<bigint>(address, "getThreshold"), view.read<readonly Address[]>(address, "getOwners"), view.read<bigint>(address, "getMinDelay")]);
  if (threshold !== null && signers !== null) return { address, kind: "multisig", threshold: Number(threshold), signers: signers.length };
  if (delay !== null) return { address, kind: "timelock", delaySeconds: Number(delay) };
  const owner = depth < 3 ? await view.read<Address>(address, "owner") : null;
  return { address, kind: "contract", ...(owner ? { owner: await classifyActor(view, owner, depth + 1) } : {}) };
}

type ProxyFacts = Inspection["proxy"];

async function detectProxy(view: ChainView, address: Address, code: Hex, facts: BytecodeFacts): Promise<ProxyFacts> {
  const minimal = minimalProxyTarget(code);
  if (minimal) return { kind: "minimal", implementation: minimal };
  const [impl, admin, beacon, legacy, proxiable, slotZero] = await Promise.all([
    view.slot(address, SLOTS.implementation),
    view.slot(address, SLOTS.admin),
    view.slot(address, SLOTS.beacon),
    view.slot(address, SLOTS.legacyImplementation),
    view.slot(address, SLOTS.proxiable),
    view.slot(address, zeroHash),
  ]);
  const beaconAddress = slotAddress(beacon);
  if (beaconAddress) {
    const implementation = await view.read<Address>(beaconAddress, "implementation");
    const owner = await view.read<Address>(beaconAddress, "owner");
    return { kind: "beacon", beacon: beaconAddress, ...(implementation ? { implementation } : {}), authority: await classifyActor(view, owner ?? beaconAddress) };
  }
  const implementation = slotAddress(impl) ?? slotAddress(legacy) ?? slotAddress(proxiable);
  if (implementation && facts.hasDelegatecall) {
    const adminAddress = slotAddress(admin);
    if (adminAddress) return { kind: "transparent", implementation, admin: adminAddress, authority: await classifyActor(view, adminAddress) };
    const implementationFacts = readBytecode(await view.code(implementation));
    const upgradeable = implementationFacts.selectors.has(SELECTOR.upgradeToAndCall) || implementationFacts.selectors.has(SELECTOR.upgradeTo);
    if (!upgradeable) return { kind: "custom", implementation };
    const owner = await view.read<Address>(address, "owner");
    return { kind: "uups", implementation, ...(owner ? { authority: await classifyActor(view, owner) } : {}) };
  }
  const master = slotAddress(slotZero);
  if (master && facts.hasDelegatecall && size(code) < 400 && (await view.read<bigint>(address, "getThreshold")) !== null) return { kind: "safe", implementation: master };
  if (facts.selectors.has(SELECTOR.facets)) return { kind: "diamond" };
  return { kind: "none" };
}

async function readRoles(view: ChainView, address: Address, facts: BytecodeFacts): Promise<Inspection["roles"]> {
  if (!facts.selectors.has(SELECTOR.hasRole)) return { supported: false, complete: true, holders: [] };
  const windows: [bigint, bigint][] = [];
  for (let from = 0n; from <= view.blockNumber; from += LOG_WINDOW + 1n) windows.push([from, from + LOG_WINDOW > view.blockNumber ? view.blockNumber : from + LOG_WINDOW]);
  try {
    // One window at a time: public nodes rate-limit eth_getLogs per IP.
    const logs = [];
    for (const [fromBlock, toBlock] of windows) logs.push(...(await view.client.getLogs({ address, event: abi[11], fromBlock, toBlock })));
    const unique = new Map(logs.map((log) => [`${log.args.role}:${log.args.account}`, log.args as { role: Hex; account: Address }]));
    const checked = await Promise.all([...unique.values()].map(async ({ role, account }) => ((await view.read<boolean>(address, "hasRole", [role, account])) ? { role, name: ROLE_NAMES.get(role) ?? `${role.slice(0, 10)}…`, holder: account } : null)));
    const holders = checked.filter((h): h is RoleHolder => h !== null).sort((a, b) => (a.name + a.holder < b.name + b.holder ? -1 : 1));
    return { supported: true, complete: true, holders };
  } catch {
    return { supported: true, complete: false, holders: [] };
  }
}

export async function inspectContract(view: ChainView, address: Address): Promise<{ inspection: Inspection; facts: BytecodeFacts; code: Hex; effectiveCode: Hex }> {
  const code = await view.code(address);
  if (code === "0x" || code.startsWith("0xef0100")) {
    const inspection: Inspection = { accountKind: code === "0x" ? "wallet" : "delegated-wallet", runtimeHash: codeHash(code), runtimeBytes: size(code), effectiveRuntimeHash: codeHash(code), proxy: { kind: "none" }, roles: { supported: false, complete: true, holders: [] } };
    return { inspection, facts: readBytecode("0x"), code, effectiveCode: code };
  }
  const ownFacts = readBytecode(code);
  const proxy = await detectProxy(view, address, code, ownFacts);
  const effectiveCode = proxy.implementation ? await view.code(proxy.implementation) : code;
  const facts = proxy.implementation ? readBytecode(effectiveCode) : ownFacts;
  const [owner, roles, name, symbol, decimals, totalSupply, balance] = await Promise.all([
    view.read<Address>(address, "owner"),
    readRoles(view, address, facts),
    view.read<string>(address, "name"),
    view.read<string>(address, "symbol"),
    view.read<number>(address, "decimals"),
    view.read<bigint>(address, "totalSupply"),
    view.read<bigint>(address, "balanceOf", [address]),
  ]);
  const isToken = symbol !== null && decimals !== null && totalSupply !== null && balance !== null;
  const nft = isToken ? null : await readCollection(view, address, facts);
  return {
    inspection: {
      accountKind: proxy.kind === "none" ? "contract" : "proxy",
      runtimeHash: codeHash(code),
      runtimeBytes: size(code),
      effectiveRuntimeHash: codeHash(effectiveCode),
      proxy,
      ...(owner !== null ? { owner: await classifyActor(view, owner) } : {}),
      roles,
      ...(isToken ? { token: { name: name ?? symbol, symbol, decimals, totalSupply: totalSupply.toString() } } : {}),
      ...(nft ? { nft: { standard: nft, ...(name ? { name } : {}), ...(symbol ? { symbol } : {}), ...(totalSupply !== null ? { totalSupply: totalSupply.toString() } : {}) } } : {}),
    },
    facts,
    code,
    effectiveCode,
  };
}

// ERC-165 ids for ERC-721 and ERC-1155; asked only when the code exposes supportsInterface.
async function readCollection(view: ChainView, address: Address, facts: BytecodeFacts): Promise<"ERC-721" | "ERC-1155" | null> {
  if (!facts.selectors.has("0x01ffc9a7")) return null;
  if (await view.read<boolean>(address, "supportsInterface", ["0x80ac58cd"])) return "ERC-721";
  return (await view.read<boolean>(address, "supportsInterface", ["0xd9b67a26"])) ? "ERC-1155" : null;
}

export const upgradeable = (kind: ProxyKind): boolean => kind === "transparent" || kind === "uups" || kind === "beacon";
