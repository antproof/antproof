import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { inspectContract, viewAt } from "@antproof/engine/inspect";
import { SKILLS, manifestOf } from "@antproof/engine/skills";
import type { AnalysisResult } from "@antproof/engine/client";
import { z, ZodError } from "zod";
import { compareChecks, findProof, getCheck, requestCheck, waitForCheck } from "./checks";
import { env } from "./env";
import { HttpError, plain, rateLimit } from "./http";
import { addressInput, chainInput, hashInput, uuidInput } from "./inputs";
import { getServer } from "./server";

const WAIT_SECONDS = 50;
const chainField = z.number().int().describe("4663 for Robinhood Chain Mainnet, 46630 for Testnet");
const addressField = z.string().describe("Contract address, 0x and 40 hex characters");
const skillField = z.enum(SKILLS.map((s) => s.id) as [string, ...string[]]);
const readOnly = { readOnlyHint: true, openWorldHint: true };

type ToolReply = { content: { type: "text"; text: string }[]; isError?: boolean };

async function reply(work: () => Promise<unknown>): Promise<ToolReply> {
  try {
    return { content: [{ type: "text", text: JSON.stringify(plain(await work()), null, 2) }] };
  } catch (error) {
    if (!(error instanceof HttpError || error instanceof ZodError)) console.error(JSON.stringify({ scope: "mcp", error: (error as Error).message }));
    const text = error instanceof ZodError ? (error.issues[0]?.message ?? "Invalid input") : error instanceof HttpError ? error.message : "The tool could not finish. Try again.";
    return { isError: true, content: [{ type: "text", text }] };
  }
}

const finished = (check: Awaited<ReturnType<typeof getCheck>>) => ({
  checkId: check.id,
  status: check.status,
  url: `${env().PUBLIC_URL}/check/${check.id}`,
  ...(check.error ? { error: check.error } : {}),
  ...(check.result ? { digest: check.digest, analyzer: check.result.analyzer, skill: check.result.skill, block: check.result.block, source: check.result.source.status, rules: check.result.rules } : { next: "Call get_check with this checkId." }),
});

export function createMcpServer(request: Request): McpServer {
  const server = new McpServer({ name: "antproof", version: "1.0.0" }, { instructions: "Read-only checks for contracts on Robinhood Chain. Start with list_skills, then run_rule_check. Keep UNKNOWN verdicts as UNKNOWN. No tool signs or sends a transaction." });
  const heavy = () => rateLimit(request, "check", 12);

  server.registerTool("list_skills", { title: "List skills", description: "Lists every versioned skill with its rules, content hash and registry key.", inputSchema: {}, annotations: readOnly }, () => reply(async () => SKILLS.map((s) => ({ id: s.id, version: s.version, name: s.name, purpose: s.purpose, hash: s.hash, rules: s.rules.map((r) => r.id) }))));

  server.registerTool("inspect_contract", { title: "Inspect contract", description: "Reads account kind, proxy layout, implementation, owner, roles and token metadata at the latest block.", inputSchema: { chainId: chainField, address: addressField }, annotations: readOnly }, (input) => reply(async () => {
    heavy();
    const chainId = chainInput.parse(input.chainId);
    const client = getServer().targets[chainId];
    const block = await client.getBlockNumber();
    const { inspection } = await inspectContract(viewAt(client, block), addressInput.parse(input.address));
    return { chainId, block, ...inspection };
  }));

  server.registerTool("verify_source", { title: "Verify source", description: "Recompiles the published source and compares it with the deployed bytecode.", inputSchema: { chainId: chainField, address: addressField }, annotations: readOnly }, (input) => reply(async () => {
    heavy();
    const { id } = await requestCheck({ chainId: chainInput.parse(input.chainId), address: addressInput.parse(input.address), skillId: "source-match", origin: "MCP" });
    const check = await waitForCheck(id, WAIT_SECONDS);
    return check.result ? { checkId: id, url: `${env().PUBLIC_URL}/check/${id}`, block: check.result.block, ...check.result.source } : finished(check);
  }));

  server.registerTool("run_rule_check", { title: "Run rule check", description: "Runs a skill and returns a verdict, evidence and limitation for every rule.", inputSchema: { chainId: chainField, address: addressField, skill: skillField.default("token-core") }, annotations: readOnly }, (input) => reply(async () => {
    heavy();
    const { id } = await requestCheck({ chainId: chainInput.parse(input.chainId), address: addressInput.parse(input.address), skillId: input.skill, origin: "MCP" });
    return finished(await waitForCheck(id, WAIT_SECONDS));
  }));

  server.registerTool("get_check", { title: "Get check", description: "Returns a check by id, including one that was still running.", inputSchema: { checkId: z.string() }, annotations: readOnly }, (input) => reply(async () => finished(await getCheck(uuidInput.parse(input.checkId)))));

  server.registerTool("read_proof", { title: "Read proof", description: "Reads an on-chain proof by proof id or transaction hash.", inputSchema: { id: z.string() }, annotations: readOnly }, (input) => reply(async () => {
    const proof = await findProof(hashInput.parse(input.id));
    if (!proof) throw new HttpError(404, "No proof has this id or transaction hash.");
    const { analysis, ...record } = proof;
    return { ...record, url: `${env().PUBLIC_URL}/proof/${proof.id}`, rules: (analysis?.result as unknown as AnalysisResult | null)?.rules ?? [] };
  }));

  server.registerTool("recheck_proof", { title: "Recheck proof", description: "Runs the same skill again and lists what changed since a recorded proof.", inputSchema: { id: z.string() }, annotations: readOnly }, (input) => reply(async () => {
    heavy();
    const proof = await findProof(hashInput.parse(input.id));
    const before = proof?.analysis?.result as unknown as AnalysisResult | null | undefined;
    if (!proof || !before) throw new HttpError(404, "No recheckable proof has this id.");
    const { id } = await requestCheck({ chainId: chainInput.parse(proof.targetChainId), address: addressInput.parse(proof.target), skillId: before.skill.id, origin: "MCP" });
    const check = await waitForCheck(id, WAIT_SECONDS);
    return { ...finished(check), changes: check.result ? compareChecks(before, check.result) : [] };
  }));

  for (const skill of SKILLS) {
    const text = JSON.stringify({ ...manifestOf(skill), hash: skill.hash }, null, 2);
    server.registerResource(skill.id, `antproof://skills/${skill.id}/${skill.version}`, { title: skill.name, description: skill.purpose, mimeType: "application/json" }, async (uri) => ({ contents: [{ uri: uri.href, mimeType: "application/json", text }] }));
    server.registerPrompt(`check-${skill.id}`, { title: `Check with ${skill.name}`, description: skill.purpose, argsSchema: { address: z.string(), chainId: z.string().default("4663") } }, ({ address, chainId }) => ({
      messages: [{ role: "user", content: { type: "text", text: `Check ${address} on chain ${chainId} with the ANTPROOF skill ${skill.id}@${skill.version}.\n\n${skill.steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}` } }],
    }));
  }
  return server;
}
