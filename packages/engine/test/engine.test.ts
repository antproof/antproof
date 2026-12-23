import { HttpRequestError, RpcRequestError } from "viem";
import { describe, expect, it } from "vitest";
import { compileSolidity } from "../src/compiler.ts";
import { linkLibraries } from "../src/match.ts";
import { compareCode, minimalProxyTarget, readBytecode, splitMetadata } from "../src/bytecode.ts";
import { canonicalJson, packVerdicts, unpackVerdicts } from "../src/digest.ts";
import { isTransportFailure } from "../src/inspect.ts";
import { buildGraph } from "../src/graph.ts";
import { RULES, runRule, type RuleContext } from "../src/rules.ts";
import { SKILLS } from "../src/skills.ts";
import type { Actor, Inspection, Verdict } from "../src/types.ts";

const OWNER = "0x00000000000000000000000000000000000000A1";
const SOLC = "0.8.28+commit.7893614a";
const TOKEN = `
abstract contract Base {
  address public owner = msg.sender; uint256 public totalSupply; mapping(address => uint256) public balanceOf;
  modifier onlyOwner() { require(msg.sender == owner); _; }
  function _update(address f, address t, uint256 v) internal { if (f == address(0)) totalSupply += v; else balanceOf[f] -= v; if (t == address(0)) totalSupply -= v; else balanceOf[t] += v; }
  function _mint(address t, uint256 v) internal { _update(address(0), t, v); }
  function transfer(address t, uint256 v) external virtual returns (bool) { _update(msg.sender, t, v); return true; }
}`;

const actor = (kind: Actor["kind"]): Actor => ({ address: OWNER, kind });
const compiled = new Map<string, ReturnType<typeof compileSolidity>>();
function compile(body: string) {
  const source = `// SPDX-License-Identifier: MIT\npragma solidity ^0.8.0;${TOKEN}\n${body}`;
  if (!compiled.has(source)) compiled.set(source, compileSolidity(SOLC, { language: "Solidity", sources: { "T.sol": { content: source } }, settings: {} }));
  return compiled.get(source)!;
}

async function check(ruleId: string, body: string, owner: Actor["kind"] = "wallet", extra: Partial<Inspection> = {}, view: unknown = null): Promise<Verdict> {
  const output = await compile(body);
  const graph = buildGraph(output, "T.sol", "T")!;
  const inspection: Inspection = {
    accountKind: "contract", runtimeHash: "0x", runtimeBytes: 1, effectiveRuntimeHash: "0x", proxy: { kind: "none" }, owner: actor(owner),
    roles: { supported: false, complete: true, holders: [] }, token: { name: "T", symbol: "T", decimals: 18, totalSupply: "1" }, ...extra,
  };
  const ctx = { chainId: 46630, target: OWNER, inspection, facts: { selectors: new Set(), hasDelegatecall: false, hasSelfdestruct: false, hasCallcode: false }, graph, sourceStatus: "EXACT_MATCH", view } as unknown as RuleContext;
  return (await runRule(RULES[ruleId]!, ctx)).verdict;
}

describe("supply.fixed", () => {
  it.each([
    ["plain token", "contract T is Base { constructor() { _mint(msg.sender, 1); } }", "wallet", "PASS"],
    ["owner mint", "contract T is Base { function mint(address t, uint256 v) external onlyOwner { _mint(t, v); } }", "wallet", "FAIL"],
    ["owner mint after renounce", "contract T is Base { function mint(address t, uint256 v) external onlyOwner { _mint(t, v); } }", "none", "PASS"],
    ["mint hidden behind another name", "contract T is Base { function sync(uint256 v) external onlyOwner { _mint(owner, v); } }", "wallet", "FAIL"],
    ["burn through a shared supply hook", "contract T is Base { function _before(address f, address t, uint256 v) internal { if (f == address(0)) totalSupply += v; if (t == address(0)) totalSupply -= v; } function burn(uint256 v) external { _before(msg.sender, address(0), v); balanceOf[msg.sender] -= v; } }", "wallet", "PASS"],
    ["direct balance credit", "contract T is Base { function deposit() external payable { balanceOf[msg.sender] += msg.value; } }", "none", "FAIL"],
  ] as const)("%s", async (_name, body, owner, verdict) => expect(await check("supply.fixed", body, owner)).toBe(verdict));
});

describe("transfer.open and fees.locked", () => {
  const gate = "contract T is Base { bool public open; mapping(address => bool) public blocked; uint256 public tax; function setOpen(bool v) external onlyOwner { open = v; } function setTax(uint256 v) external onlyOwner { tax = v; } function transfer(address t, uint256 v) external override returns (bool) { require(open && !blocked[t]); _update(msg.sender, t, v - v * tax / 100); return true; } }";
  const idle = "contract T is Base { bool public flag; uint256 public note; function setFlag(bool v) external onlyOwner { flag = v; } function setNote(uint256 v) external onlyOwner { note = v; } }";
  it("flags settings that transfers read", async () => {
    expect(await check("transfer.open", gate)).toBe("FAIL");
    expect(await check("fees.locked", gate)).toBe("FAIL");
  });
  it("ignores settings that transfers never read", async () => {
    expect(await check("transfer.open", idle)).toBe("PASS");
    expect(await check("fees.locked", idle)).toBe("PASS");
  });
  it("treats renounced settings as locked", async () => expect(await check("fees.locked", gate, "none")).toBe("PASS"));
});

describe("nft-collection", () => {
  const nft = { token: undefined, nft: { standard: "ERC-721" as const, totalSupply: "10" } };
  const base = "mapping(uint256 => address) public ownerOf; uint256 public minted; string public baseURI; function tokenURI(uint256) external view returns (string memory) { return baseURI; } function _mint721(address t) internal { ownerOf[++minted] = t; }";
  const run = (rule: string, body: string, owner: Actor["kind"] = "wallet", flag: boolean | null = null) =>
    check(rule, `contract T is Base { ${base} ${body} }`, owner, nft, { blockNumber: 1n, client: { readContract: async () => { if (flag === null) throw new RpcRequestError({ body: {}, url: "http://rpc", error: { code: 3, message: "execution reverted" } }); return flag; } } });
  it.each([
    ["fixed cap", "uint256 public constant MAX_SUPPLY = 10; function mint() external { require(minted < MAX_SUPPLY); _mint721(msg.sender); }", "wallet", "PASS"],
    ["no cap", "function mint() external { _mint721(msg.sender); }", "wallet", "FAIL"],
    ["cap the owner can raise", "uint256 public maxSupply = 10; function setMax(uint256 v) external onlyOwner { maxSupply = v; } function mint() external { require(minted < maxSupply); _mint721(msg.sender); }", "wallet", "FAIL"],
    ["raisable cap after renounce", "uint256 public maxSupply = 10; function setMax(uint256 v) external onlyOwner { maxSupply = v; } function mint() external { require(minted < maxSupply); _mint721(msg.sender); }", "none", "PASS"],
    ["minting closed", "", "wallet", "PASS"],
    ["fee and per-wallet limits are not a cap", "uint256 public constant MAX_BPS = 10000; uint256 public constant MAX_PER_WALLET = 2; mapping(address => uint256) public mintedBy; function mint() external { require(MAX_BPS > 0 && mintedBy[msg.sender]++ < MAX_PER_WALLET); _mint721(msg.sender); }", "wallet", "FAIL"],
  ] as const)("supply: %s", async (_name, body, owner, verdict) => expect(await run("nft.supply-capped", body, owner)).toBe(verdict));
  const setter = "function setBaseURI(string calldata v) external onlyOwner { baseURI = v; }";
  const frozen = "bool public frozen; function freeze() external onlyOwner { frozen = true; } function setBaseURI(string calldata v) external onlyOwner { require(!frozen); baseURI = v; }";
  it("fails when the owner can swap the base URI", async () => expect(await run("nft.metadata-frozen", setter)).toBe("FAIL"));
  it("passes once ownership is renounced", async () => expect(await run("nft.metadata-frozen", setter, "none")).toBe("PASS"));
  it("passes when the freeze flag reads true", async () => expect(await run("nft.metadata-frozen", frozen, "wallet", true)).toBe("PASS"));
  it("fails while the freeze flag reads false", async () => expect(await run("nft.metadata-frozen", frozen, "wallet", false)).toBe("FAIL"));
  it("stays unknown when the flag cannot be read", async () => expect(await run("nft.metadata-frozen", frozen, "wallet", null)).toBe("UNKNOWN"));
  it("passes without any setter", async () => expect(await run("nft.metadata-frozen", "")).toBe("PASS"));
  it("skips fungible tokens", async () => expect(await check("nft.metadata-frozen", "contract T is Base {}")).toBe("NOT_APPLICABLE"));
});

describe("assets.no-admin-exit", () => {
  it("flags an owner withdrawal", async () => expect(await check("assets.no-admin-exit", "contract T is Base { function sweep() external onlyOwner { payable(owner).transfer(address(this).balance); } }")).toBe("FAIL"));
  it("accepts a token without one", async () => expect(await check("assets.no-admin-exit", "contract T is Base {}")).toBe("PASS"));
});

describe("bytecode", () => {
  it("separates metadata and compares code", async () => {
    const one = (await compile("contract T is Base {}")).contracts!["T.sol"]!.T!.evm!.deployedBytecode!.object;
    const two = (await compile("contract T is Base { } //")).contracts!["T.sol"]!.T!.evm!.deployedBytecode!.object;
    expect(splitMetadata(`0x${one}`).metadata.length).toBeGreaterThan(20);
    expect(compareCode(`0x${one}`, `0x${one}0000`)).toBe("exact");
    expect(compareCode(`0x${one}`, `0x${two}`)).toBe("code");
    expect(compareCode(`0x${one}`, `0x60006000${two}`)).toBe("none");
    expect(readBytecode(`0x${one}`).selectors.has("0xa9059cbb")).toBe(true);
  });

  it("fills library placeholders from the deployed code and nothing else", () => {
    const library = "ab".repeat(20);
    const hole = `__$${"c".repeat(34)}$__`;
    expect(linkLibraries(`6001${hole}6002`, `0x6001${library}6002`)).toBe(`0x6001${library}6002`);
    expect(linkLibraries(`6001${hole}6002`, `0x6001${library}6003`)).toBe(`0x6001${library}6002`);
    expect(linkLibraries(`6001${hole}`, "0x6001")).toBe(`0x6001${"0".repeat(40)}`);
  });
  it("ignores opcode bytes that cannot execute", () => {
    expect(readBytecode("0x6000ff").hasSelfdestruct).toBe(true); // PUSH1 0, SELFDESTRUCT
    expect(readBytecode("0x60ff00").hasSelfdestruct).toBe(false); // 0xff is PUSH data
    expect(readBytecode("0x00fff4").hasSelfdestruct).toBe(false); // after STOP, before any JUMPDEST
    expect(readBytecode("0xfe5bff").hasSelfdestruct).toBe(true); // a JUMPDEST makes it reachable again
  });
  it("reads minimal proxy targets", () => expect(minimalProxyTarget(`0x363d3d373d3d3d363d73${"11".repeat(20)}5af43d82803e903d91602b57fd5bf3`)).toBe("0x1111111111111111111111111111111111111111"));
});

describe("digest", () => {
  it("is stable across key order", () => expect(canonicalJson({ b: 1, a: [{ d: 1, c: undefined }] })).toBe('{"a":[{"d":1}],"b":1}'));
  it("round-trips verdict counts", () => {
    const rules = (["PASS", "PASS", "FAIL", "UNKNOWN"] as Verdict[]).map((verdict) => ({ verdict })) as never;
    expect(unpackVerdicts(packVerdicts({ rules }))).toEqual({ PASS: 2, FAIL: 1, UNKNOWN: 1, NOT_APPLICABLE: 0, ERROR: 0 });
  });
  it("gives every skill its own hash", () => expect(new Set(SKILLS.map((s) => s.hash)).size).toBe(SKILLS.length));
});

describe("read failures", () => {
  const url = "https://rpc.example";
  const rpcError = (code: number, message: string) => new RpcRequestError({ body: {}, url, error: { code, message } });
  it("treats only execution failures as an absent function", () => {
    expect(isTransportFailure(rpcError(3, "execution reverted"))).toBe(false);
    expect(isTransportFailure(rpcError(-32603, "internal error"))).toBe(true);
    expect(isTransportFailure(rpcError(-32000, "historical state is not available"))).toBe(true);
    expect(isTransportFailure(new HttpRequestError({ url, status: 429 }))).toBe(true);
  });
});

describe("upgrade.delay through roles", () => {
  const LOCK = "0x00000000000000000000000000000000000000B2";
  const view = { code: async (a: string) => (a === LOCK ? "0x60" : "0x"), read: async (a: string, fn: string) => (a === LOCK && fn === "getMinDelay" ? 86400n : null) };
  const run = async (holders: { name: string; holder: string }[]) => {
    const inspection = { proxy: { kind: "uups", implementation: OWNER }, roles: { supported: true, complete: true, holders } };
    return (await runRule(RULES["upgrade.delay"]!, { inspection, view } as unknown as RuleContext)).verdict;
  };
  it("passes when every role holder is a timelock", async () => expect(await run([{ name: "DEFAULT_ADMIN_ROLE", holder: LOCK }])).toBe("PASS"));
  it("fails when a wallet holds the admin role", async () => expect(await run([{ name: "DEFAULT_ADMIN_ROLE", holder: OWNER }])).toBe("FAIL"));
  it("stays unknown when another role sits with a wallet", async () => expect(await run([{ name: "DEFAULT_ADMIN_ROLE", holder: LOCK }, { name: "PUBLISHER_ROLE", holder: OWNER }])).toBe("UNKNOWN"));
});
