import { encodeFunctionData, formatUnits, parseAbi, toFunctionSelector, zeroAddress, type Address } from "viem";
import type { BytecodeFacts } from "./bytecode.ts";
import type { ContractGraph, EntryPoint } from "./graph.ts";
import { classifyActor, isTransportFailure, upgradeable, type ChainView } from "./inspect.ts";
import type { Actor, Evidence, Inspection, RuleResult, SourceStatus, Verdict } from "./types.ts";

export type RuleContext = {
  chainId: number;
  target: Address;
  view: ChainView;
  inspection: Inspection;
  facts: BytecodeFacts;
  graph: ContractGraph | null;
  sourceStatus: SourceStatus;
};

type Outcome = { verdict: Verdict; summary: string; evidence: Evidence[] };
export type Rule = { id: string; title: string; question: string; limitation: string; check(ctx: RuleContext): Promise<Outcome> | Outcome };

const DAY = 86_400;
const MAX_LISTED = 8;

const outcome = (verdict: Verdict, summary: string, evidence: Evidence[] = []): Outcome => ({ verdict, summary, evidence });

export function describeActor(actor: Actor): string {
  switch (actor.kind) {
    case "none": return "nobody (renounced)";
    case "wallet": return `a single wallet ${actor.address}`;
    case "multisig": return `a ${actor.threshold}-of-${actor.signers} multisig ${actor.address}`;
    case "timelock": return `a timelock ${actor.address} with a ${formatDelay(actor.delaySeconds ?? 0)} delay`;
    case "contract": return actor.owner ? `contract ${actor.address}, owned by ${describeActor(actor.owner)}` : `contract ${actor.address}`;
  }
}

const formatDelay = (seconds: number) => (seconds >= DAY ? `${+(seconds / DAY).toFixed(1)} day` : seconds >= 3600 ? `${+(seconds / 3600).toFixed(1)} hour` : `${seconds} second`);

export function finalActor(actor: Actor): Actor {
  return actor.kind === "contract" && actor.owner ? finalActor(actor.owner) : actor;
}

const callEvidence = (points: EntryPoint[], note: (p: EntryPoint) => string): Evidence[] =>
  points.slice(0, MAX_LISTED).map((p) => ({ kind: "source", label: p.signature, value: note(p) }));

const guardText = (p: EntryPoint) => (p.guard.kind === "none" ? "open to any caller" : `gated by ${p.guard.detail}`);

// A gated function is dead only when the owner is gone and no role system can replace the owner.
function isLive(ctx: RuleContext, point: EntryPoint): boolean {
  if (point.guard.kind === "owner") return ctx.inspection.owner?.kind !== "none";
  if (point.guard.kind === "role" && ctx.inspection.roles.supported && ctx.inspection.roles.complete) return ctx.inspection.roles.holders.length > 0;
  return true;
}

const has = (facts: BytecodeFacts, signature: string) => facts.selectors.has(toFunctionSelector(signature));
const needsSource = (ctx: RuleContext) => outcome("UNKNOWN", ctx.sourceStatus === "MISMATCH" ? "Published source does not match the deployed code, so it cannot support a conclusion." : "This rule needs source that recompiles to the deployed code.", [{ kind: "source", label: "Source status", value: ctx.sourceStatus }]);

const SUPPLY_NAME = /totalSupply|_supply$/i;
// Crediting a balance without debiting another one creates tokens, even when totalSupply() is derived.
const creditsOnly = (p: EntryPoint) => p.writes.some((w) => /balance|_owned/i.test(w.name) && w.type.startsWith("mapping(address") && w.increases && !w.decreases);
const mints = (p: EntryPoint) => creditsOnly(p) || p.reaches.some((n) => /^_*(mint|issue|safeMint|mintShares)/i.test(n)) || p.writes.some((w) => SUPPLY_NAME.test(w.name) && w.increases && !w.decreases && !p.reaches.some((n) => n === "_update" || n === "_transfer"));
const isUserFlow = (p: EntryPoint) => /^(transfer|transferFrom|approve|permit|increaseAllowance|decreaseAllowance|transferAndCall|transferFromAndCall|approveAndCall)$/.test(p.name);
const isSetup = (p: EntryPoint) => /^(initialize|init|reinitialize|initializeV\d+|setUp)$/i.test(p.name);

const mintAbi = parseAbi(["function mint(address to, uint256 amount)"]);

async function simulateMint(ctx: RuleContext, from: Address): Promise<boolean> {
  try {
    await ctx.view.client.call({ account: from, to: ctx.target, data: encodeFunctionData({ abi: mintAbi, args: [from, 1n] }), blockNumber: ctx.view.blockNumber });
    return true;
  } catch (error) {
    if (isTransportFailure(error)) throw error;
    return false;
  }
}

const sourceMatch: Rule = {
  id: "code.source-match",
  title: "Published source is the deployed code",
  question: "Does the published source compile to the bytecode that is running?",
  limitation: "Compares runtime bytecode after masking constructor-set immutables. It does not judge what the code does.",
  check: ({ sourceStatus, inspection }) => {
    const evidence: Evidence[] = [
      { kind: "bytecode", label: "Deployed runtime hash", value: inspection.effectiveRuntimeHash },
      { kind: "source", label: "Source status", value: sourceStatus },
    ];
    if (sourceStatus === "EXACT_MATCH" || sourceStatus === "VERIFIED_UPGRADEABLE") return outcome("PASS", "Recompiling the published source gives the deployed code.", evidence);
    if (sourceStatus === "MISMATCH") return outcome("FAIL", "Recompiling the published source gives different code.", evidence);
    return outcome("UNKNOWN", sourceStatus === "UNAVAILABLE" ? "No published source was found." : "The published source could not be recompiled here.", evidence);
  },
};

const fixedSupply: Rule = {
  id: "supply.fixed",
  title: "Supply cannot grow",
  question: "Can anyone create new tokens?",
  limitation: "Follows internal calls and storage writes in matched source. Supply changes made by an external contract are outside its reach.",
  async check(ctx) {
    const { inspection, graph, facts } = ctx;
    if (!inspection.token) return outcome("NOT_APPLICABLE", "The target does not expose a fungible token interface.");
    const supply: Evidence = { kind: "call", label: "totalSupply()", value: `${formatUnits(BigInt(inspection.token.totalSupply), inspection.token.decimals)} ${inspection.token.symbol}` };
    if (has(facts, "mint(address,uint256)")) {
      const candidates = [inspection.owner?.address, ...inspection.roles.holders.map((h) => h.holder)].filter((a): a is Address => !!a && a !== zeroAddress).slice(0, 5);
      for (const from of candidates) {
        if (await simulateMint(ctx, from)) return outcome("FAIL", `${from} can create new tokens. A mint call from that address succeeds at the inspected block.`, [supply, { kind: "simulation", label: "mint(address,uint256)", value: `succeeds from ${from}` }]);
      }
    }
    if (!graph) return needsSource(ctx);
    const paths = graph.entryPoints.filter((p) => mints(p) && !isUserFlow(p) && !isSetup(p));
    const live = paths.filter((p) => isLive(ctx, p));
    if (live.length) return outcome("FAIL", `${live.length === 1 ? "One function" : `${live.length} functions`} can increase supply.`, [supply, ...callEvidence(live, guardText)]);
    if (paths.length) return outcome("PASS", "Minting code exists, and nobody holds the permission it needs.", [supply, ...callEvidence(paths, (p) => `${guardText(p)}, permission has no holder`)]);
    return outcome("PASS", "No callable function increases supply.", [supply, { kind: "source", label: "Functions traced", value: String(graph.entryPoints.length) }]);
  },
};

const ownerControl: Rule = {
  id: "control.owner",
  title: "No single key owns the contract",
  question: "Who is the owner, and is it one wallet?",
  limitation: "Reads owner() and classifies the holder. Signers of a multisig may still be one person.",
  check({ inspection, graph }) {
    const { owner } = inspection;
    if (!owner) return graph ? outcome("NOT_APPLICABLE", "The contract has no owner() function.") : outcome("UNKNOWN", "No owner() function answered, and source is not available to rule out other ownership.");
    const evidence: Evidence[] = [{ kind: "call", label: "owner()", value: describeActor(owner) }];
    const last = finalActor(owner);
    if (last.kind === "none") return outcome("PASS", "Ownership is renounced.", evidence);
    if (last.kind === "wallet") return outcome("FAIL", "One wallet holds ownership.", evidence);
    if (last.kind === "multisig") return (last.threshold ?? 0) >= 2 ? outcome("PASS", `Ownership needs ${last.threshold} of ${last.signers} signers.`, evidence) : outcome("FAIL", "The owner is a multisig that one signer can operate.", evidence);
    if (last.kind === "timelock") return outcome("PASS", "Ownership sits behind a timelock.", evidence);
    return outcome("UNKNOWN", "The owner is a contract whose control could not be resolved.", evidence);
  },
};

const roleControl: Rule = {
  id: "control.roles",
  title: "No wallet holds a privileged role",
  question: "Do privileged roles remain after ownership is renounced?",
  limitation: "Covers OpenZeppelin-style AccessControl roles found in RoleGranted events and confirmed with hasRole().",
  async check({ inspection, view, graph }) {
    const { roles } = inspection;
    const outsideRoles = graph?.entryPoints.filter((p) => p.guard.kind === "role") ?? [];
    if (!roles.supported && outsideRoles.length) return outcome("UNKNOWN", "Functions are gated by roles that live in another contract.", callEvidence(outsideRoles, guardText));
    if (!roles.supported) return graph ? outcome("NOT_APPLICABLE", "The contract does not use role-based access control.") : outcome("UNKNOWN", "No role interface was found in the bytecode, and source is not available to confirm.");
    if (!roles.complete) return outcome("UNKNOWN", "Role history could not be read completely.");
    const actors = await Promise.all(roles.holders.map(async (h) => ({ ...h, code: await view.code(h.holder) })));
    const evidence = actors.slice(0, MAX_LISTED).map((h): Evidence => ({ kind: "event", label: h.name, value: `${h.holder}${h.code === "0x" ? " (wallet)" : " (contract)"}` }));
    const wallets = actors.filter((h) => h.code === "0x");
    if (!roles.holders.length) return outcome("PASS", "No address holds a role.", evidence);
    return wallets.length ? outcome("FAIL", `${wallets.length} of ${roles.holders.length} role assignments belong to plain wallets.`, evidence) : outcome("PASS", "Every role is held by a contract.", evidence);
  },
};

const upgradeLocked: Rule = {
  id: "upgrade.locked",
  title: "Code cannot be replaced",
  question: "Can the logic change behind this address?",
  limitation: "Recognizes EIP-1967, EIP-1822, EIP-1167, beacon, Safe and diamond layouts.",
  check({ inspection, facts, graph }) {
    const { proxy } = inspection;
    const evidence: Evidence[] = [
      ...(proxy.implementation ? [{ kind: "storage", label: "Implementation", value: proxy.implementation } as Evidence] : []),
      ...(proxy.beacon ? [{ kind: "storage", label: "Beacon", value: proxy.beacon } as Evidence] : []),
      ...(proxy.admin ? [{ kind: "storage", label: "Proxy admin", value: proxy.admin } as Evidence] : []),
      ...(proxy.authority ? [{ kind: "call", label: "Upgrade authority", value: describeActor(proxy.authority) } as Evidence] : []),
    ];
    if (upgradeable(proxy.kind)) {
      if (proxy.authority && finalActor(proxy.authority).kind === "none") return outcome("PASS", "The proxy remains, and nobody can upgrade it.", evidence);
      return outcome("FAIL", `The address is a ${proxy.kind} proxy and its code can be replaced.`, evidence);
    }
    if (proxy.kind === "minimal") return outcome("PASS", "A minimal proxy points to one fixed implementation.", evidence);
    if (proxy.kind === "diamond") return outcome("UNKNOWN", "The contract is a diamond. Its facets need a dedicated check.", evidence);
    if (proxy.kind === "safe" || proxy.kind === "custom") return outcome("UNKNOWN", "Code is delegated to another contract through a layout without a standard upgrade path.", evidence);
    if (!facts.hasDelegatecall) return outcome("PASS", "The code has no delegatecall and no proxy slot is set.", [{ kind: "bytecode", label: "DELEGATECALL", value: "absent" }]);
    return graph ? outcome("PASS", "No proxy slot is set. A delegatecall exists inside library or utility code.", [{ kind: "bytecode", label: "DELEGATECALL", value: "present, no proxy slot" }]) : outcome("UNKNOWN", "The code can delegatecall and its source is not available.", [{ kind: "bytecode", label: "DELEGATECALL", value: "present" }]);
  },
};

const upgradeDelay: Rule = {
  id: "upgrade.delay",
  title: "Upgrades wait in public",
  question: "Is there a delay between announcing an upgrade and running it?",
  limitation: "Detects OpenZeppelin TimelockController holders, through owner() or AccessControl roles. Custom delay logic inside a proxy is reported as unknown.",
  async check({ inspection, view }) {
    const { proxy, roles } = inspection;
    if (!upgradeable(proxy.kind)) return outcome("NOT_APPLICABLE", "The target is not an upgradeable proxy.");
    if (!proxy.authority) return roleDelay(view, roles);
    const last = finalActor(proxy.authority);
    const evidence: Evidence[] = [{ kind: "call", label: "Upgrade authority", value: describeActor(proxy.authority) }];
    if (last.kind === "none") return outcome("NOT_APPLICABLE", "Nobody holds upgrade rights.", evidence);
    if (last.kind === "timelock") return (last.delaySeconds ?? 0) > 0 ? outcome("PASS", `Upgrades wait for a ${formatDelay(last.delaySeconds!)} delay.`, evidence) : outcome("FAIL", "The timelock delay is set to zero.", evidence);
    if (last.kind === "wallet" || last.kind === "multisig") return outcome("FAIL", "Upgrade rights are held directly, with no delay.", evidence);
    return outcome("UNKNOWN", "The upgrade authority is a contract without a recognized delay.", evidence);
  },
};

// Without owner(), upgrade rights sit behind roles. The admin role can grant any role, so it always reaches upgrades.
async function roleDelay(view: ChainView, roles: Inspection["roles"]): Promise<Outcome> {
  if (!roles.supported || !roles.complete || !roles.holders.length) return outcome("UNKNOWN", "Upgrade rights are not exposed through owner().", roles.holders.slice(0, MAX_LISTED).map((h) => ({ kind: "event", label: h.name, value: h.holder })));
  const holders = await Promise.all(roles.holders.map(async (h) => ({ ...h, actor: await classifyActor(view, h.holder) })));
  const evidence = holders.slice(0, MAX_LISTED).map((h): Evidence => ({ kind: "event", label: h.name, value: describeActor(h.actor) }));
  const delays = holders.map((h) => (h.actor.kind === "timelock" ? (h.actor.delaySeconds ?? 0) : 0));
  if (delays.every((d) => d > 0)) return outcome("PASS", `Every role sits behind a timelock. Upgrades wait at least ${formatDelay(Math.min(...delays))}.`, evidence);
  if (holders.some((h) => /^(DEFAULT_ADMIN_ROLE|UPGRADER_ROLE)$/.test(h.name) && h.actor.kind !== "timelock")) return outcome("FAIL", "An admin role is held directly, so upgrades need no delay.", evidence);
  return outcome("UNKNOWN", "Some roles are held outside a timelock, and the role that gates upgrades is not named.", evidence);
}

type Knob = { point: EntryPoint; variable: string; type: string };

// Finds state that transfers read and that a gated function can change.
function transferKnobs(ctx: RuleContext, graph: ContractGraph, matches: (type: string) => boolean): Knob[] {
  const reads = new Map(graph.entryPoints.filter((p) => p.name === "transfer" || p.name === "transferFrom").flatMap((p) => p.reads).map((r) => [r.name, r.type]));
  return graph.entryPoints
    .filter((p) => !isUserFlow(p) && !isSetup(p) && p.guard.kind !== "none" && isLive(ctx, p))
    .flatMap((point) => point.writes.filter((w) => reads.has(w.name) && matches(w.type) && !/balance|allowance|nonce|supply/i.test(w.name)).map((w) => ({ point, variable: w.name, type: w.type })));
}

const isSwitch = (type: string) => type === "bool" || /^mapping\(address => bool\)$/.test(type) || (type.startsWith("mapping(") && type.endsWith("=> bool)"));
const isAmount = (type: string) => /^uint\d+$/.test(type);
const knobEvidence = (knobs: Knob[]): Evidence[] => knobs.slice(0, MAX_LISTED).map((k) => ({ kind: "source", label: k.point.signature, value: `writes ${k.variable} (${k.type}), read by transfers, ${guardText(k.point)}` }));

const openTransfers: Rule = {
  id: "transfer.open",
  title: "Transfers cannot be switched off",
  question: "Can someone pause trading or block an address?",
  limitation: "Traces switches and address lists stored in the token itself, plus external contracts consulted during a transfer.",
  check(ctx) {
    if (!ctx.inspection.token) return outcome("NOT_APPLICABLE", "The target does not expose a fungible token interface.");
    if (!ctx.graph) {
      const known = ["pause()", "blacklist(address)", "addToBlacklist(address)", "setTradingEnabled(bool)"].filter((s) => has(ctx.facts, s));
      return known.length && ctx.inspection.owner?.kind !== "none" ? outcome("FAIL", "The bytecode exposes known transfer controls.", known.map((s) => ({ kind: "bytecode", label: s, value: toFunctionSelector(s) }))) : needsSource(ctx);
    }
    const knobs = transferKnobs(ctx, ctx.graph, isSwitch);
    if (knobs.length) return outcome("FAIL", "A privileged function can stop transfers for some or all holders.", knobEvidence(knobs));
    const outside = [...new Set(ctx.graph.entryPoints.filter((p) => /^transfer(From)?$/.test(p.name)).flatMap((p) => p.reads).filter((r) => /^(contract|address)\b/.test(r.type)).map((r) => `${r.name} (${r.type})`))];
    if (outside.length) return outcome("UNKNOWN", "Transfers consult another contract, which can hold its own controls.", outside.slice(0, MAX_LISTED).map((v) => ({ kind: "source", label: "Read during transfer", value: v })));
    return outcome("PASS", "No privileged switch or address list affects transfers.", [{ kind: "source", label: "Functions traced", value: String(ctx.graph.entryPoints.length) }]);
  },
};

const boundedFees: Rule = {
  id: "fees.locked",
  title: "Transfer fees and limits are locked",
  question: "Can someone change the tax, the maximum transaction or the maximum wallet?",
  limitation: "Covers numeric settings read inside the token transfer path. Fees charged by a pool or hook are separate.",
  check(ctx) {
    if (!ctx.inspection.token) return outcome("NOT_APPLICABLE", "The target does not expose a fungible token interface.");
    if (!ctx.graph) return needsSource(ctx);
    const knobs = transferKnobs(ctx, ctx.graph, isAmount);
    return knobs.length ? outcome("FAIL", "A privileged function can change a number that transfers depend on.", knobEvidence(knobs)) : outcome("PASS", "No privileged function changes a number used by transfers.", [{ kind: "source", label: "Functions traced", value: String(ctx.graph.entryPoints.length) }]);
  },
};

const assetControl: Rule = {
  id: "assets.no-admin-exit",
  title: "No privileged asset withdrawal",
  question: "Can a privileged key move or burn assets it does not own?",
  limitation: "Flags gated functions that send value out or burn from an arbitrary account. Some are ordinary rescue functions.",
  check(ctx) {
    if (!ctx.graph) return needsSource(ctx);
    const exits = ctx.graph.entryPoints.filter((p) => !isUserFlow(p) && ["owner", "role"].includes(p.guard.kind) && isLive(ctx, p) && (p.movesValue || (/burn|seize|wipe|confiscate|forceTransfer/i.test(p.name) && p.reaches.some((n) => /^_*(burn|transfer|update)/i.test(n)))));
    return exits.length ? outcome("FAIL", "A privileged function can move or burn assets.", callEvidence(exits, (p) => `${p.movesValue ? "sends value out" : "burns or moves balances"}, ${guardText(p)}`)) : outcome("PASS", "No privileged function sends value out or burns from others.", [{ kind: "source", label: "Functions traced", value: String(ctx.graph.entryPoints.length) }]);
  },
};

const permanentCode: Rule = {
  id: "code.permanent",
  title: "Contract cannot self-destruct",
  question: "Can the code remove itself?",
  limitation: "Walks reachable opcodes in the deployed runtime, skipping PUSH data, bytes after a halt and the metadata trailer.",
  check: ({ facts }) => {
    const evidence: Evidence[] = [{ kind: "bytecode", label: "SELFDESTRUCT", value: facts.hasSelfdestruct ? "present" : "absent" }];
    return facts.hasSelfdestruct ? outcome("UNKNOWN", "A SELFDESTRUCT byte is present. It may be reachable code or embedded data.", evidence) : outcome("PASS", "The deployed code has no SELFDESTRUCT opcode.", evidence);
  },
};

const PONS_FACTORIES = [
  { name: "Pons v3", address: "0x134216dE473810945cD63d6c874e7a5c42E64ced" },
  { name: "Pons v2", address: "0x7eD598BcEf8bd9Edd8C97A195C6d13f40801EC7e" },
] as const;
const PHASES = ["Trading on the curve", "Curve closed, pool pending", "Trading on Uniswap v4", "Rescued by the factory owner"];
const ponsAbi = parseAbi([
  "struct LaunchedToken { address token; address curve; address deployer; address creatorFeeRecipient; address pairToken; uint256 graduationThreshold; uint24 poolFee; int24 tickSpacing; uint16 creatorTaxBps; bool buybackEnabled; uint8 phase; uint256 sweptQuote; uint256 sweptTokens; uint256 sweptAt; bool exists; }",
  "function getLaunchedToken(address token) view returns (LaunchedToken)",
]);

const ponsLaunch: Rule = {
  id: "pons.launch",
  title: "Launched by a Pons factory",
  question: "Does an official Pons factory recognize this token?",
  limitation: "Reads the v2 and v3 factories on Robinhood Chain mainnet. Tokens from v1 and archived factories return unknown.",
  async check({ chainId, view, target }) {
    if (chainId !== 4663) return outcome("NOT_APPLICABLE", "Pons factories are deployed on Robinhood Chain mainnet.");
    const answers = await Promise.all(PONS_FACTORIES.map(async (factory) => ({ factory, launch: await readLaunch(view, factory.address, target) })));
    const hit = answers.find((a) => a.launch);
    if (!hit?.launch) return outcome("UNKNOWN", "Neither the v2 nor the v3 factory has a launch record for this address.", PONS_FACTORIES.map((f) => ({ kind: "call", label: `${f.name} factory`, value: "no record" })));
    return outcome("PASS", `${hit.factory.name} lists this token as its own launch.`, [
      { kind: "call", label: `${hit.factory.name} factory`, value: hit.factory.address },
      { kind: "call", label: "Paired with", value: hit.launch.pairToken === zeroAddress ? "ETH" : hit.launch.pairToken },
      { kind: "call", label: "Creator tax", value: `${hit.launch.creatorTaxBps / 100}%` },
      { kind: "call", label: "Phase", value: PHASES[hit.launch.phase] ?? String(hit.launch.phase) },
    ]);
  },
};

export type PonsLaunch = { token: Address; deployer: Address; pairToken: Address; creatorTaxBps: number; phase: number };

export async function readLaunch(view: ChainView, factory: Address, token: Address): Promise<PonsLaunch | null> {
  try {
    const launch = await view.client.readContract({ address: factory, abi: ponsAbi, functionName: "getLaunchedToken", args: [token], blockNumber: view.blockNumber });
    if (!launch.exists) return null;
    return { token: launch.token, deployer: launch.deployer, pairToken: launch.pairToken, creatorTaxBps: launch.creatorTaxBps, phase: launch.phase };
  } catch (error) {
    if (isTransportFailure(error)) throw error;
    return null;
  }
}

const ENTRY_POINTS = new Map([
  ["0x5ff137d4b0fdcd49dca30c7cf57e578a026d2789", "v0.6"],
  ["0x0000000071727de22e5e9d8baf0edac6f37da032", "v0.7"],
  ["0x4337084d9e255ff0702461cf8895ce9e3b5ff108", "v0.8"],
]);
const accountAbi = parseAbi(["function entryPoint() view returns (address)"]);

const accountEntryPoint: Rule = {
  id: "account.entry-point",
  title: "Smart account trusts a canonical EntryPoint",
  question: "Which EntryPoint can execute through this account?",
  limitation: "Covers accounts that expose entryPoint(). Canonical addresses are the published v0.6, v0.7 and v0.8 deployments.",
  async check({ view, target, facts }) {
    const validates = has(facts, "validateUserOp((address,uint256,bytes,bytes,bytes32,uint256,bytes32,bytes,bytes),bytes32,uint256)") || has(facts, "validateUserOp((address,uint256,bytes,bytes,uint256,uint256,uint256,uint256,uint256,bytes,bytes),bytes32,uint256)");
    if (!validates) return outcome("NOT_APPLICABLE", "The target does not implement ERC-4337 validateUserOp.");
    const entryPoint = await view.client.readContract({ address: target, abi: accountAbi, functionName: "entryPoint", blockNumber: view.blockNumber }).catch((error: unknown) => {
      if (isTransportFailure(error)) throw error;
      return null;
    });
    if (!entryPoint) return outcome("UNKNOWN", "The account does not expose its EntryPoint.");
    const version = ENTRY_POINTS.get(entryPoint.toLowerCase());
    const evidence: Evidence[] = [{ kind: "call", label: "entryPoint()", value: version ? `${entryPoint} (${version})` : entryPoint }];
    return version ? outcome("PASS", `The account trusts the canonical ${version} EntryPoint.`, evidence) : outcome("FAIL", "The account trusts an EntryPoint outside the canonical deployments.", evidence);
  },
};

const notCollection = () => outcome("NOT_APPLICABLE", "The target does not report ERC-721 or ERC-1155 through ERC-165.");
const sizeEvidence = (ctx: RuleContext): Evidence[] => (ctx.inspection.nft?.totalSupply ? [{ kind: "call", label: "totalSupply()", value: ctx.inspection.nft.totalSupply }] : []);
// A supply cap names both a limit and what it limits; fee, price and per-wallet limits do not bound the collection.
const isCapName = (name: string) => /max|cap|limit/i.test(name) && /supply|mint|token|claim|count|item|edition|size|cap/i.test(name) && !/bps|fee|royalt|price|wallet|per|batch|tx|gas/i.test(name);
const isCount = (type: string) => /^(uint\d*|mapping\(uint\d* => uint\d*\))$/.test(type);
// Variables any live function besides setup can overwrite. Constants and immutables never appear here.
const writable = (ctx: RuleContext, graph: ContractGraph) => new Set(graph.entryPoints.filter((p) => !isSetup(p) && isLive(ctx, p)).flatMap((p) => p.writes.map((w) => w.name)));

const collectionCap: Rule = {
  id: "nft.supply-capped",
  title: "Collection size has a hard cap",
  question: "Can the collection grow past its stated size?",
  limitation: "Looks for a max, cap or limit that every live mint path reads and no live function can rewrite. A cap enforced by another contract is outside its reach.",
  check(ctx) {
    if (!ctx.inspection.nft) return notCollection();
    if (!ctx.graph) return needsSource(ctx);
    const paths = ctx.graph.entryPoints.filter((p) => mints(p) && !isSetup(p) && isLive(ctx, p));
    if (!paths.length) return outcome("PASS", "No callable function mints new items.", [...sizeEvidence(ctx), { kind: "source", label: "Functions traced", value: String(ctx.graph.entryPoints.length) }]);
    const open = writable(ctx, ctx.graph);
    const capOf = (p: EntryPoint) => p.reads.filter((r) => isCapName(r.name) && isCount(r.type) && !open.has(r.name)).map((r) => r.name);
    const uncapped = paths.filter((p) => !capOf(p).length);
    if (uncapped.length) return outcome("FAIL", `${uncapped.length === 1 ? "One mint function runs" : `${uncapped.length} mint functions run`} without a cap that stays fixed.`, [...sizeEvidence(ctx), ...callEvidence(uncapped, (p) => `${guardText(p)}, no fixed cap on its path`)]);
    return outcome("PASS", "Every mint path stops at a cap that no function can raise.", [...sizeEvidence(ctx), ...callEvidence(paths, (p) => `${guardText(p)}, capped by ${capOf(p).join(", ")}`)]);
  },
};

const NOT_METADATA = /owner|balance|approv|operator|supply|index|nonce|counter|royalt/i;
const FREEZE_NAME = /frozen|freeze|locked|permanent|sealed/i;

const frozenMetadata: Rule = {
  id: "nft.metadata-frozen",
  title: "Metadata cannot be swapped",
  question: "Can someone change what the tokens point to after you buy?",
  limitation: "Traces state read by tokenURI() or uri() and the gated functions that write it. A public freeze flag is read onchain; a private one is not.",
  async check(ctx) {
    if (!ctx.inspection.nft) return notCollection();
    if (!ctx.graph) return needsSource(ctx);
    const uriPaths = ctx.graph.entryPoints.filter((p) => p.name === "tokenURI" || p.name === "uri");
    if (!uriPaths.length) return outcome("UNKNOWN", "The matched source has no tokenURI() or uri() function.");
    const reads = new Map(uriPaths.flatMap((p) => p.reads).map((r) => [r.name, r.type]));
    const setters = ctx.graph.entryPoints
      .filter((p) => !isSetup(p) && !mints(p) && p.guard.kind !== "none" && isLive(ctx, p))
      .map((point) => ({ point, vars: point.writes.filter((w) => reads.has(w.name) && !NOT_METADATA.test(w.name)).map((w) => w.name) }))
      .filter((s) => s.vars.length);
    const live: typeof setters = [];
    let unread = false;
    for (const setter of setters) {
      const flags = setter.point.reads.filter((r) => r.type === "bool" && FREEZE_NAME.test(r.name));
      const states = await Promise.all(flags.map((f) => readFlag(ctx, f.name)));
      if (states.includes(true)) continue;
      if (states.includes(null)) unread = true;
      live.push(setter);
    }
    const evidence = live.slice(0, MAX_LISTED).map((s): Evidence => ({ kind: "source", label: s.point.signature, value: `writes ${s.vars.join(", ")}, ${guardText(s.point)}` }));
    if (live.length && unread) return outcome("UNKNOWN", "Metadata setters sit behind a freeze flag whose state cannot be read.", evidence);
    if (live.length) return outcome("FAIL", "A privileged function can change what the tokens point to.", evidence);
    const outside = [...reads].filter(([, type]) => /^(contract|address)\b/.test(type)).map(([name, type]) => `${name} (${type})`);
    if (outside.length) return outcome("UNKNOWN", "tokenURI() asks another contract, which can change its own answer.", outside.slice(0, MAX_LISTED).map((value) => ({ kind: "source", label: "Read by tokenURI", value })));
    return outcome("PASS", setters.length ? "Every metadata setter is frozen or has no holder." : "No live function changes what tokenURI() returns.", [{ kind: "source", label: "Functions traced", value: String(ctx.graph.entryPoints.length) }]);
  },
};

async function readFlag(ctx: RuleContext, name: string): Promise<boolean | null> {
  try {
    return await ctx.view.client.readContract({ address: ctx.target, abi: parseAbi([`function ${name}() view returns (bool)`]), functionName: name, blockNumber: ctx.view.blockNumber });
  } catch (error) {
    if (isTransportFailure(error)) throw error;
    return null;
  }
}

export const RULES = Object.fromEntries([sourceMatch, fixedSupply, ownerControl, roleControl, upgradeLocked, upgradeDelay, openTransfers, boundedFees, assetControl, permanentCode, ponsLaunch, accountEntryPoint, collectionCap, frozenMetadata].map((rule) => [rule.id, rule])) as Record<string, Rule>;

export async function runRule(rule: Rule, ctx: RuleContext): Promise<RuleResult> {
  const base = { id: rule.id, title: rule.title, limitation: rule.limitation };
  try {
    return { ...base, ...(await rule.check(ctx)) };
  } catch (error) {
    return { ...base, verdict: "ERROR", summary: "The check could not finish because a read failed.", evidence: [{ kind: "call", label: "Reason", value: (error as Error).message.split("\n")[0]!.slice(0, 160) }] };
  }
}

