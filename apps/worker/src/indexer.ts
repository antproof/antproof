import { antProofRecorderAbi, antProofRegistryAbi } from "@antproof/protocol";
import { SKILLS } from "@antproof/engine";
import { hexToString, parseEventLogs, zeroHash, type Hex } from "viem";
import { appClient, db, deployment, log } from "./context.ts";

const CURSOR = `protocol:${deployment.chainId}:${deployment.contracts.recorder.address}`;
// Public Robinhood Chain nodes answer at most 100,000 blocks per log query.
const WINDOW = 99_999n;
const CONFIRMATIONS = 2n;
const LABELS = { 1: "OFFICIAL", 2: "COMMUNITY" } as const;
const text = (value: Hex) => hexToString(value, { size: 32 });

export async function indexProtocol(): Promise<void> {
  const head = (await appClient.getBlockNumber()) - CONFIRMATIONS;
  const cursor = await db.cursor.findUnique({ where: { id: CURSOR } });
  let from = cursor ? cursor.block + 1n : BigInt(deployment.startBlock);
  while (from <= head) {
    const to = from + WINDOW > head ? head : from + WINDOW;
    await indexRange(from, to);
    from = to + 1n;
  }
}

async function indexRange(fromBlock: bigint, toBlock: bigint): Promise<void> {
  const logs = await appClient.getLogs({ address: [deployment.contracts.registry.address, deployment.contracts.recorder.address], fromBlock, toBlock });
  const times = new Map(await Promise.all([...new Set(logs.map((l) => l.blockNumber))].map(async (n) => [n, new Date(Number((await appClient.getBlock({ blockNumber: n })).timestamp) * 1000)] as const)));
  const skills = parseEventLogs({ abi: antProofRegistryAbi, logs });
  const records = parseEventLogs({ abi: antProofRecorderAbi, logs });
  await db.$transaction(async (tx) => {
    for (const event of skills) {
      if (event.eventName === "SkillPublished") {
        const { skillKey: key, skillId, version, contentHash } = event.args;
        const data = { skillId, version, contentHash, txHash: event.transactionHash, blockNumber: event.blockNumber, publishedAt: times.get(event.blockNumber)! };
        await tx.skillVersion.upsert({ where: { key }, create: { key, ...data }, update: data });
      }
      if (event.eventName === "SkillStatusChanged") await tx.skillVersion.update({ where: { key: event.args.skillKey }, data: { active: event.args.active } });
    }
    for (const event of records) {
      const recordedAt = times.get(event.blockNumber)!;
      if (event.eventName === "ProofRecorded") {
        const { proofId: id, submitter, label, proof } = event.args;
        const analysis = await tx.analysis.findFirst({ where: { digest: proof.resultDigest }, select: { id: true } });
        const data = {
          label: LABELS[label as 1 | 2], submitter, target: proof.target, targetChainId: Number(proof.targetChainId), inspectedBlock: proof.inspectedBlock, skillKey: proof.skillKey, skillHash: proof.skillHash,
          analyzer: text(proof.analyzer), sourceHash: proof.sourceHash, runtimeHash: proof.runtimeHash, resultDigest: proof.resultDigest, verdicts: BigInt(proof.verdicts),
          txHash: event.transactionHash, logIndex: event.logIndex, blockNumber: event.blockNumber, recordedAt, analysisId: analysis?.id ?? null,
        };
        await tx.proof.upsert({ where: { id }, create: { id, ...data }, update: data });
      }
      if (event.eventName === "ReceiptRecorded") {
        const { agent, inputHash, outputHash, tool } = event.args;
        const key = { txHash: event.transactionHash, logIndex: event.logIndex };
        const data = { agent, inputHash, outputHash, tool: text(tool), blockNumber: event.blockNumber, recordedAt };
        await tx.receipt.upsert({ where: { txHash_logIndex: key }, create: { ...key, ...data }, update: data });
      }
    }
    await tx.cursor.upsert({ where: { id: CURSOR }, create: { id: CURSOR, block: toBlock }, update: { block: toBlock } });
  }, { timeout: 30_000 });
  if (logs.length) log("indexer", "indexed", { from: fromBlock.toString(), to: toBlock.toString(), logs: logs.length });
}

export async function assertPublishedSkills(): Promise<void> {
  for (const skill of SKILLS) {
    const onchain = await appClient.readContract({ address: deployment.contracts.registry.address, abi: antProofRegistryAbi, functionName: "getSkill", args: [skill.key] });
    // A new version ships before its timelocked publish executes; recording waits for the registry, checks do not.
    if (onchain.contentHash === zeroHash) { log("indexer", "skill not in registry yet", { skill: `${skill.id}@${skill.version}` }); continue; }
    if (onchain.contentHash !== skill.hash) throw new Error(`Skill ${skill.id}@${skill.version} does not match the hash in the registry. Publish a new version first.`);
  }
}
