import { isAddress } from "viem";
import { analyze } from "./analyze.ts";
import { isChainId } from "./chains.ts";
import { resultDigest } from "./digest.ts";
import { findSkill } from "./skills.ts";

const [chain = "", address = "", skillId = "token-core"] = process.argv.slice(2);
const chainId = Number(chain);
const skill = findSkill(skillId);
if (!isChainId(chainId) || !isAddress(address) || !skill) throw new Error("Usage: cli.ts <46630|4663> <address> [skill]");
const result = await analyze({ chainId, address, skill });
if (process.env.JSON) console.log(JSON.stringify(result, null, 2));
else {
  console.log(`${result.inspection.token?.symbol ?? result.source.target.contractName ?? address} | ${result.inspection.proxy.kind} | source ${result.source.status} (runtime ${(result.source.implementation ?? result.source.target).runtimeMatch}, creation ${(result.source.implementation ?? result.source.target).creationMatch}) | ${resultDigest(result)}`);
  for (const rule of result.rules) console.log(`  ${rule.verdict.padEnd(14)} ${rule.id.padEnd(22)} ${rule.summary}${rule.evidence.slice(0, 3).map((e) => `\n${" ".repeat(20)}- ${e.label}: ${e.value}`).join("")}`);
}
