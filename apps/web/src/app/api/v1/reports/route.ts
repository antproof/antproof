import { resultDigest, type AnalysisResult } from "@antproof/engine/client";
import { findSkill } from "@antproof/engine/skills";
import type { Prisma } from "@antproof/db";
import { z } from "zod";
import { HttpError, json, rateLimit, readBody, route } from "@/lib/http";
import { addressInput, chainInput, hashInput } from "@/lib/inputs";
import { getServer } from "@/lib/server";

const verdict = z.enum(["PASS", "FAIL", "UNKNOWN", "NOT_APPLICABLE", "ERROR"]);
const resultShape = z.looseObject({
  schema: z.literal("antproof.result/1"),
  chainId: chainInput,
  target: addressInput,
  skill: z.looseObject({ id: z.string() }),
  rules: z.array(z.looseObject({ id: z.string().max(60), verdict })).min(1).max(40),
});

export const POST = route(async (request) => {
  rateLimit(request, "report", 10);
  const body = await readBody(request, z.object({ proofId: hashInput, result: resultShape }));
  const { db } = getServer();
  const proof = await db.proof.findUnique({ where: { id: body.proofId }, include: { report: true } });
  if (!proof || proof.label !== "COMMUNITY") throw new HttpError(404, "Record the community proof on chain first, then attach its result.");
  if (proof.report) throw new HttpError(409, "This proof already has a result attached.");
  if (!findSkill(body.result.skill.id)) throw new HttpError(400, "The result uses an unknown skill.");
  const result = body.result as unknown as AnalysisResult;
  if (resultDigest(result) !== proof.resultDigest || result.target !== proof.target || result.chainId !== proof.targetChainId) throw new HttpError(422, "The result does not hash to the digest recorded on chain.");
  await db.communityReport.create({ data: { proofId: proof.id, result: result as unknown as Prisma.InputJsonValue } });
  return json({ proofId: proof.id, status: "PENDING", url: `/proof/${proof.id}` }, { status: 202 });
}, { open: true });
