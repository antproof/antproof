import "server-only";
import type { AnalysisOrigin, Prisma } from "@antproof/db";
import { diffResults, toProofStruct, type AnalysisResult, type ChainId } from "@antproof/engine/client";
import { findSkill, SKILLS } from "@antproof/engine/skills";
import { PROOF_TYPES, proofDomain } from "@antproof/protocol";
import type { Address, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { env } from "./env";
import { HttpError } from "./http";
import { getServer } from "./server";

const REUSE_SECONDS = 60;
const MAX_QUEUE = 200;
const SIGNATURE_SECONDS = 900;

export async function requestCheck(input: { chainId: ChainId; address: Address; skillId: string; origin: AnalysisOrigin }) {
  const { db } = getServer();
  const skill = findSkill(input.skillId);
  if (!skill) throw new HttpError(400, `Unknown skill. Available: ${SKILLS.map((s) => s.id).join(", ")}`);
  const recent = await db.analysis.findFirst({
    where: { chainId: input.chainId, address: input.address, skillId: skill.id, status: { not: "FAILED" }, createdAt: { gt: new Date(Date.now() - REUSE_SECONDS * 1000) } },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true },
  });
  if (recent) return recent;
  if ((await db.analysis.count({ where: { status: "QUEUED" } })) >= MAX_QUEUE) throw new HttpError(503, "The queue is full. Try again shortly.");
  return db.analysis.create({ data: { ...input, skillVersion: skill.version }, select: { id: true, status: true } });
}

export async function getCheck(id: string) {
  const check = await getServer().db.analysis.findUnique({ where: { id }, include: { proofs: { orderBy: { recordedAt: "asc" } }, changes: true } });
  if (!check) throw new HttpError(404, "This check does not exist.");
  return { ...check, result: check.result as unknown as AnalysisResult | null };
}

export async function waitForCheck(id: string, seconds: number) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const check = await getCheck(id);
    if (check.status === "DONE" || check.status === "FAILED" || Date.now() > end) return check;
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
}

export async function attestCheck(id: string, submitter: Address) {
  const { db, deployment } = getServer();
  const check = await getCheck(id);
  if (check.status !== "DONE" || !check.result) throw new HttpError(409, "The check has not finished.");
  const skill = findSkill(check.result.skill.id);
  if (!skill || skill.hash !== check.result.skill.hash) throw new HttpError(409, "This check used an older skill version. Run it again to record it.");
  // The recorder reverts for a skill the registry does not list yet, so stop before the wallet asks for gas.
  if (!(await db.skillVersion.findUnique({ where: { key: skill.key }, select: { key: true } }))) throw new HttpError(409, `${skill.name} ${skill.version} is landing in the registry. Its checks can be recorded once the publish executes.`);
  const proof = toProofStruct(check.result, skill.key);
  const deadline = BigInt(Math.floor(Date.now() / 1000) + SIGNATURE_SECONDS);
  const account = privateKeyToAccount(env().ATTESTER_PRIVATE_KEY);
  const signature = await account.signTypedData({ domain: proofDomain(deployment.chainId, deployment.contracts.recorder.address), types: PROOF_TYPES, primaryType: "Proof", message: { ...proof, submitter, deadline } });
  return { proof, deadline, signature, recorder: deployment.contracts.recorder.address, chainId: deployment.chainId };
}

export const isAttester = (address: string) => privateKeyToAccount(env().ATTESTER_PRIVATE_KEY).address.toLowerCase() === address.toLowerCase();

export const compareChecks = (before: AnalysisResult, after: AnalysisResult) => diffResults(before, after);

export async function findProof(id: Hex) {
  const { db } = getServer();
  return db.proof.findFirst({ where: { OR: [{ id }, { txHash: id }] }, include: { analysis: true, report: true } });
}

export const checkSummary = {
  id: true, chainId: true, address: true, skillId: true, status: true, name: true, symbol: true, proxyKind: true, sourceStatus: true, passCount: true, failCount: true, unknownCount: true, naCount: true, errorCount: true, blockNumber: true, finishedAt: true, digest: true, origin: true,
} satisfies Prisma.AnalysisSelect;
