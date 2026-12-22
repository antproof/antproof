import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import hre from "hardhat";
import { encodeDeployData, encodeFunctionData, getAddress, type Abi, type Address, type Hex } from "viem";

// Publishes the source of every deployed contract to Blockscout and Sourcify, then asks both again until each one is a full match.
// Sourcify matters on mainnet: its Blockscout refuses non-browser clients, so the engine reads mainnet source from Sourcify.
// hardhat-verify is not used: it sends a trimmed input first, whose remappings change the metadata hash, and Blockscout accepts that as a partial match.
const { viem } = await hre.network.create();
const chainId = await (await viem.getPublicClient()).getChainId();
const { contracts, timelockDelay } = JSON.parse(readFileSync(new URL(`../../packages/protocol/deployments/${chainId}.json`, import.meta.url), "utf8")) as {
  timelockDelay: number;
  contracts: Record<"registry" | "recorder" | "timelock", { address: Address; implementation: Address | null }>;
};
const { registry, recorder, timelock } = contracts;
if (!process.env.DEPLOYER_ADDRESS || !process.env.ATTESTER_ADDRESS || !registry.implementation || !recorder.implementation) throw new Error("DEPLOYER_ADDRESS, ATTESTER_ADDRESS and a complete deployment file are required");
const admin = getAddress(process.env.DEPLOYER_ADDRESS);
const attester = getAddress(process.env.ATTESTER_ADDRESS);
const explorer = hre.config.chainDescriptors.get(BigInt(chainId))?.blockExplorers.blockscout;
if (!explorer?.apiUrl) throw new Error(`No Blockscout explorer configured for chain ${chainId}`);

const PROXY = "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy";
const registryInit = encodeFunctionData({ abi: (await hre.artifacts.readArtifact("AntProofRegistry")).abi, functionName: "initialize", args: [timelock.address, admin] });
const recorderInit = encodeFunctionData({ abi: (await hre.artifacts.readArtifact("AntProofRecorder")).abi, functionName: "initialize", args: [timelock.address, attester, registry.address] });

const jobs: { address: Address; contract: string; constructorArgs: unknown[] }[] = [
  { address: timelock.address, contract: "contracts/AntProofTimelock.sol:AntProofTimelock", constructorArgs: [timelockDelay, [admin], [admin]] },
  { address: registry.implementation, contract: "contracts/AntProofRegistry.sol:AntProofRegistry", constructorArgs: [] },
  { address: recorder.implementation, contract: "contracts/AntProofRecorder.sol:AntProofRecorder", constructorArgs: [] },
  { address: registry.address, contract: PROXY, constructorArgs: [registry.implementation, registryInit] },
  { address: recorder.address, contract: PROXY, constructorArgs: [recorder.implementation, recorderInit] },
];

const SOURCIFY = "https://sourcify.dev/server/v2";
const UA = { "user-agent": "antproof-verify/1.0" };
// null: the explorer cannot be reached from a script (Cloudflare challenge), so only Sourcify can be checked.
const fullyVerified = async (address: Address) => {
  const response = await fetch(`${explorer.url}/api/v2/smart-contracts/${address}`).catch(() => null);
  if (!response?.headers.get("content-type")?.includes("json")) return null;
  return ((await response.json()) as { is_fully_verified?: boolean }).is_fully_verified === true;
};
const sourcified = async (address: Address) => ((await (await fetch(`${SOURCIFY}/contract/${chainId}/${address}`, { headers: UA })).json()) as { match?: string | null }).match === "exact_match";
const done = async (address: Address) => (await sourcified(address)) && (await fullyVerified(address)) !== false;

// Rebuilds the exact solc input from the contract's own metadata (its sources and settings, remappings included), so the explorer recompiles to the same metadata hash.
async function submit({ address, contract, constructorArgs }: (typeof jobs)[number], toExplorer: boolean, toSourcify: boolean) {
  const artifact = await hre.artifacts.readArtifact(contract);
  const id = artifact.buildInfoId;
  const [inputPath, outputPath] = id ? await Promise.all([hre.artifacts.getBuildInfoPath(id), hre.artifacts.getBuildInfoOutputPath(id)]) : [];
  if (!inputPath || !outputPath || !artifact.inputSourceName) throw new Error(`No build info for ${contract}, run hardhat build`);
  const { input } = JSON.parse(readFileSync(inputPath, "utf8")) as { input: { sources: Record<string, { content: string }> } };
  const { output } = JSON.parse(readFileSync(outputPath, "utf8")) as { output: { contracts: Record<string, Record<string, { metadata: string }>> } };
  const raw = output.contracts[artifact.inputSourceName]?.[artifact.contractName]?.metadata;
  if (!raw) throw new Error(`No metadata for ${contract} in its build info`);
  const metadata = JSON.parse(raw) as {
    compiler: { version: string };
    sources: Record<string, unknown>;
    settings: { compilationTarget: Record<string, string> } & Record<string, unknown>;
  };
  const { compilationTarget, ...settings } = metadata.settings;
  const [target] = Object.entries(compilationTarget).map(([source, name]) => `${source}:${name}`);
  if (!target) throw new Error(`No compilation target in the metadata of ${contract}`);
  const standardInput = {
    language: "Solidity",
    sources: Object.fromEntries(Object.keys(metadata.sources).map((name) => [name, input.sources[name]])),
    settings: { ...settings, outputSelection: { "*": { "*": ["abi", "evm.bytecode", "evm.deployedBytecode", "metadata"] } } },
  };
  if (toSourcify) {
    const answer = await fetch(`${SOURCIFY}/verify/${chainId}/${address}`, {
      method: "POST",
      headers: { ...UA, "content-type": "application/json" },
      body: JSON.stringify({ stdJsonInput: standardInput, compilerVersion: metadata.compiler.version, contractIdentifier: target }),
    });
    if (!answer.ok && answer.status !== 409) throw new Error(`Sourcify: ${await answer.text()}`);
  }
  if (!toExplorer) return;
  const bytecode = artifact.bytecode as Hex;
  const body = new URLSearchParams({
    contractaddress: address,
    sourceCode: JSON.stringify(standardInput),
    codeformat: "solidity-standard-json-input",
    contractname: target,
    compilerversion: `v${metadata.compiler.version}`,
    constructorArguments: encodeDeployData({ abi: artifact.abi as Abi, bytecode, args: constructorArgs }).slice(bytecode.length),
  });
  const answer = (await (await fetch(`${explorer!.apiUrl}?module=contract&action=verifysourcecode`, { method: "POST", body })).json()) as { status?: string; result?: string; message?: string };
  if (answer.status !== "1") throw new Error(answer.result ?? answer.message ?? "explorer refused the source");
}

let missing: Address[] = [];
for (const job of jobs) {
  const [explorerDone, sourcifyDone] = await Promise.all([fullyVerified(job.address), sourcified(job.address)]);
  if (explorerDone !== false && sourcifyDone) continue;
  missing.push(job.address);
  await submit(job, explorerDone === false, !sourcifyDone).catch((error: Error) => console.error(`${job.address}: ${error.message}`));
}

for (let attempt = 0; attempt < 12 && missing.length; attempt++) {
  await sleep(5000);
  const answers = await Promise.all(missing.map(done));
  missing = missing.filter((_, i) => !answers[i]);
}
if ((await fullyVerified(jobs[0]!.address)) === null) console.log(`${explorer.url} refuses scripts: open each address there in a browser to confirm it shows the source.`);
for (const job of jobs) console.log(`${missing.includes(job.address) ? "NOT VERIFIED" : "verified    "} ${job.address} ${job.contract.split(":")[1]}`);
if (missing.length) process.exitCode = 1;
