import { mkdirSync, writeFileSync } from "node:fs";
import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades/viem";
import { SKILLS } from "@antproof/engine";
import { encodeDeployData, encodeFunctionData, formatEther, getAddress, isAddress, type Address, type Hex } from "viem";

const EXPECTED_CHAINS: Record<string, number> = { robinhoodTestnet: 46630, robinhoodMainnet: 4663, localFork: 46630 };
const TIMELOCK_DELAY: Record<string, bigint> = { robinhoodTestnet: 3600n, robinhoodMainnet: 86_400n, localFork: 3600n };

const connection = await hre.network.create();
const { viem, networkName } = connection;
const api = await upgrades(hre, connection);
const client = await viem.getPublicClient();
const [deployer] = await viem.getWalletClients();
const attester = process.env.ATTESTER_ADDRESS;
const expectedDeployer = process.env.DEPLOYER_ADDRESS;

const chainId = await client.getChainId();
if (!deployer || chainId !== EXPECTED_CHAINS[networkName]) throw new Error(`Refusing to deploy: ${networkName} answered with chain ${chainId}`);
if (!attester || !isAddress(attester)) throw new Error("ATTESTER_ADDRESS is required");
if (networkName !== "localFork" && getAddress(expectedDeployer ?? "0x") !== getAddress(deployer.account.address)) throw new Error("DEPLOYER_ADDRESS does not match the signing key");

// Public nodes answer from several machines, so a receipt can be ahead of the next read. The local fork mines on demand.
const CONFIRMATIONS = networkName === "localFork" ? 1 : 3;
const admin = deployer.account.address;
const before = await client.getBalance({ address: admin });
const startBlock = Number(await client.getBlockNumber());
console.log(`Deploying to ${networkName} (${chainId}) from ${admin}, balance ${formatEther(before)} ETH`);

const delay = TIMELOCK_DELAY[networkName]!;
// TIMELOCK_TX continues a run that stopped after the timelock was created.
const { abi: timelockAbi, bytecode: timelockCode } = await hre.artifacts.readArtifact("AntProofTimelock");
const timelockTx = (process.env.TIMELOCK_TX as Hex | undefined) ?? (await deployer.deployContract({ abi: timelockAbi, bytecode: timelockCode, args: [delay, [admin], [admin]] }));
const timelockReceipt = await client.waitForTransactionReceipt({ hash: timelockTx, confirmations: CONFIRMATIONS });
if (timelockReceipt.status !== "success" || !timelockReceipt.contractAddress) throw new Error("Timelock deployment reverted");
const timelock = { address: getAddress(timelockReceipt.contractAddress) };
if ((await client.getTransaction({ hash: timelockTx })).input !== encodeDeployData({ abi: timelockAbi, bytecode: timelockCode, args: [delay, [admin], [admin]] })) throw new Error("TIMELOCK_TX did not create this timelock");
// The plugin checks upgrade safety. The proxy comes from our own build, so the explorer can verify it with the same compiler settings.
async function deployUups(name: "AntProofRegistry" | "AntProofRecorder", args: Address[]): Promise<{ address: Address; implementation: Address }> {
  const implementation = getAddress(String(await api.deployImplementation(name, { kind: "uups" })));
  const data = encodeFunctionData({ abi: (await hre.artifacts.readArtifact(name)).abi, functionName: "initialize", args: args as never });
  const proxy = await viem.deployContract("ERC1967Proxy", [implementation, data], { confirmations: CONFIRMATIONS });
  return { address: getAddress(proxy.address), implementation };
}
const registry = await deployUups("AntProofRegistry", [timelock.address, admin]);
const recorder = await deployUups("AntProofRecorder", [timelock.address, getAddress(attester), registry.address]);

const reg = await viem.getContractAt("AntProofRegistry", registry.address);
for (const skill of SKILLS) {
  const hash = await reg.write.publishSkill([skill.id, skill.version, skill.hash]);
  const receipt = await client.waitForTransactionReceipt({ hash, confirmations: CONFIRMATIONS });
  if (receipt.status !== "success") throw new Error(`Publishing ${skill.id} reverted`);
  console.log(`Published ${skill.id}@${skill.version} ${skill.hash}`);
}

async function creationTx(address: Address): Promise<Hex> {
  const [log] = await client.getLogs({ address, fromBlock: BigInt(startBlock), toBlock: "latest" });
  if (!log?.transactionHash) throw new Error(`No creation log for ${address}`);
  return log.transactionHash;
}

const deployment = {
  chainId,
  startBlock,
  timelockDelay: Number(delay),
  contracts: {
    registry: { name: "AntProofRegistry", ...registry, txHash: await creationTx(registry.address) },
    recorder: { name: "AntProofRecorder", ...recorder, txHash: await creationTx(recorder.address) },
    timelock: { name: "AntProofTimelock", address: getAddress(timelock.address), implementation: null, txHash: timelockTx },
  },
};
const folder = new URL("../../packages/protocol/deployments/", import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL(networkName === "localFork" ? "local.json" : `${chainId}.json`, folder), `${JSON.stringify(deployment, null, 2)}\n`);
const spent = before - (await client.getBalance({ address: admin }));
console.log(JSON.stringify(deployment.contracts, null, 2));
console.log(`Spent ${formatEther(spent)} ETH`);
