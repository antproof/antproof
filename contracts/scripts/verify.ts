import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { verifyContract } from "@nomicfoundation/hardhat-verify/verify";
import hre from "hardhat";
import { encodeFunctionData, getAddress, type Address } from "viem";

// Publishes the source of every deployed contract, then asks the explorer again whether it is verified.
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
for (const job of jobs) await verifyContract({ ...job, provider: "blockscout" }, hre).catch((error: Error) => console.error(`${job.address}: ${error.message}`));

const explorer = hre.config.chainDescriptors.get(BigInt(chainId))?.blockExplorers.blockscout?.url;
let missing = jobs.map((job) => job.address);
for (let attempt = 0; attempt < 6 && missing.length; attempt++) {
  if (attempt) await sleep(5000);
  const answers = await Promise.all(missing.map(async (address) => ((await (await fetch(`${explorer}/api/v2/smart-contracts/${address}`)).json()) as { is_verified?: boolean }).is_verified === true));
  missing = missing.filter((_, i) => !answers[i]);
}
for (const job of jobs) console.log(`${missing.includes(job.address) ? "NOT VERIFIED" : "verified    "} ${job.address} ${job.contract.split(":")[1]}`);
if (missing.length) process.exitCode = 1;
