import { mkdirSync, writeFileSync } from "node:fs";
import hre from "hardhat";
import { upgrades } from "@openzeppelin/hardhat-upgrades/viem";
import { SKILLS } from "@antproof/engine";
import { encodeFunctionData, formatEther, getAddress, isAddress, type Address, type Hex } from "viem";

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

const admin = deployer.account.address;
const before = await client.getBalance({ address: admin });
const startBlock = Number(await client.getBlockNumber());
console.log(`Deploying to ${networkName} (${chainId}) from ${admin}, balance ${formatEther(before)} ETH`);

const delay = TIMELOCK_DELAY[networkName]!;
const { contract: timelock, deploymentTransaction: timelockTx } = await viem.sendDeploymentTransaction("AntProofTimelock", [delay, [admin], [admin]]).then(async (sent) => {
  const receipt = await client.waitForTransactionReceipt({ hash: sent.deploymentTransaction.hash });
  if (receipt.status !== "success") throw new Error("Timelock deployment reverted");
  return sent;
});
// The plugin checks upgrade safety. The proxy comes from our own build, so the explorer can verify it with the same compiler settings.
async function deployUups(name: "AntProofRegistry" | "AntProofRecorder", args: Address[]): Promise<{ address: Address; implementation: Address }> {
  const implementation = getAddress(String(await api.deployImplementation(name, { kind: "uups" })));
  const data = encodeFunctionData({ abi: (await hre.artifacts.readArtifact(name)).abi, functionName: "initialize", args: args as never });
  const proxy = await viem.deployContract("ERC1967Proxy", [implementation, data]);
  return { address: getAddress(proxy.address), implementation };
}
const registry = await deployUups("AntProofRegistry", [timelock.address, admin]);
const recorder = await deployUups("AntProofRecorder", [timelock.address, getAddress(attester), registry.address]);

const reg = await viem.getContractAt("AntProofRegistry", registry.address);
for (const skill of SKILLS) {
  const hash = await reg.write.publishSkill([skill.id, skill.version, skill.hash]);
  await client.waitForTransactionReceipt({ hash });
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
    timelock: { name: "AntProofTimelock", address: getAddress(timelock.address), implementation: null, txHash: timelockTx.hash },
  },
};
const folder = new URL("../../packages/protocol/deployments/", import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL(networkName === "localFork" ? "local.json" : `${chainId}.json`, folder), `${JSON.stringify(deployment, null, 2)}\n`);
const spent = before - (await client.getBalance({ address: admin }));
console.log(JSON.stringify(deployment.contracts, null, 2));
console.log(`Spent ${formatEther(spent)} ETH`);
