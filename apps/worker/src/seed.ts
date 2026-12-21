import { antProofRecorderAbi } from "@antproof/protocol";
import { parseAbiItem, type Address } from "viem";
import { appClient, db, deployment, log, targetClients } from "./context.ts";

const TESTNET: [Address, string][] = [
  ["0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02", "token-core"],
  ["0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E", "token-core"],
  ["0x71178BAc73cBeb415514eB542a8995b82669778d", "token-core"],
  ["0xbf4479C07Dc6fdc6dAa764A0ccA06969e894275F", "token-core"],
  ["0x33e4191705c386532ba27cBF171Db86919200B94", "token-core"],
  ["0xcB87a61F711d1114dd3CC51264Fe2fCb7D461BFC", "token-core"],
  ["0x7943e237c7F95DA44E0301572D358911207852Fa", "control-surface"],
  ["0x370211b0EED274d04012dB98F6E95eF49422eD2a", "token-core"],
];
const PONS_FACTORY = "0x134216dE473810945cD63d6c874e7a5c42E64ced";
const launched = parseAbiItem("event TokenLaunchedInstant(address indexed token, address indexed deployer, address indexed pairToken, uint256 launchConfigId, uint256 positionId, int24 startTick)");

// First run only: checks well-known contracts, recent Pons launches and our own contracts.
export async function seedAnalyses(): Promise<void> {
  if (await db.analysis.count({ where: { origin: "SEED" } })) return;
  const head = await targetClients[4663].getBlockNumber();
  const launches = await targetClients[4663].getLogs({ address: PONS_FACTORY, event: launched, fromBlock: head - 400_000n, toBlock: head });
  const row = (chainId: number, address: string, skillId: string) => ({ chainId, address, skillId, skillVersion: "1.0.0", origin: "SEED" as const });
  const own = [deployment.contracts.recorder.address, deployment.contracts.registry.address];
  const exists = await appClient.readContract({ address: deployment.contracts.recorder.address, abi: antProofRecorderAbi, functionName: "proofCount" });
  await db.analysis.createMany({
    data: [
      ...TESTNET.map(([address, skill]) => row(46630, address, skill)),
      ...launches.slice(-6).map((l) => row(4663, l.args.token!, "pons-token")),
      row(4663, PONS_FACTORY, "control-surface"),
      ...own.map((address) => row(deployment.chainId, address, "control-surface")),
    ],
  });
  log("seed", "queued", { launches: launches.length, recordedProofs: exists.toString() });
}
