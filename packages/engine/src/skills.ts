import { encodeAbiParameters, keccak256, stringToHex, type Hex } from "viem";
import { canonicalJson } from "./digest.ts";
import { RULES } from "./rules.ts";

export type SkillManifest = {
  schema: "antproof.skill/1";
  id: string;
  version: string;
  name: string;
  purpose: string;
  patterns: string[];
  steps: string[];
  rules: { id: string; title: string; question: string; limitation: string }[];
};
export type Skill = SkillManifest & { hash: Hex; key: Hex };

const STEPS = [
  "Call inspect_contract and note the account kind, proxy kind, owner and inspected block.",
  "Call verify_source. Treat source as evidence only when the status is EXACT_MATCH or VERIFIED_UPGRADEABLE.",
  "Call run_rule_check with this skill id. Every rule returns its own verdict and evidence.",
  "Report each verdict as given. Keep UNKNOWN as UNKNOWN and quote the evidence next to it.",
  "Share the proof URL and the result digest so the reader can recheck the same block.",
];

function defineSkill(id: string, version: string, name: string, purpose: string, patterns: string[], ruleIds: string[]): Skill {
  const rules = ruleIds.map((ruleId) => {
    const rule = RULES[ruleId];
    if (!rule) throw new Error(`Unknown rule ${ruleId}`);
    return { id: rule.id, title: rule.title, question: rule.question, limitation: rule.limitation };
  });
  const manifest: SkillManifest = { schema: "antproof.skill/1", id, version, name, purpose, patterns, steps: STEPS, rules };
  return { ...manifest, hash: keccak256(stringToHex(canonicalJson(manifest))), key: skillKey(id, manifest.version) };
}

export const skillKey = (id: string, version: string): Hex => keccak256(encodeAbiParameters([{ type: "string" }, { type: "string" }], [id, version]));

const TOKEN_RULES = ["code.source-match", "supply.fixed", "control.owner", "control.roles", "upgrade.locked", "upgrade.delay", "transfer.open", "fees.locked", "assets.no-admin-exit", "code.permanent"];

export const SKILLS: Skill[] = [
  defineSkill("pons-token", "1.1.0", "Pons token", "Answers the questions a buyer asks about a token launched through Pons.", ["Pons v2 token", "Pons v3 token", "ERC-20"], ["pons.launch", ...TOKEN_RULES]),
  defineSkill("token-core", "1.1.0", "Token core", "Checks supply, ownership, transfer controls and upgrade rights of any fungible token.", ["ERC-20", "BeaconProxy token", "UUPS token", "Transparent proxy token"], TOKEN_RULES),
  defineSkill("control-surface", "1.1.0", "Control surface", "Maps who can change, upgrade or empty a contract.", ["Ownable", "AccessControl", "EIP-1967 proxy", "Safe", "TimelockController"], ["code.source-match", "control.owner", "control.roles", "upgrade.locked", "upgrade.delay", "assets.no-admin-exit", "code.permanent"]),
  defineSkill("source-match", "1.0.0", "Source match", "Recompiles published source and compares it with the deployed code.", ["Solidity 0.4.12 and later"], ["code.source-match"]),
  defineSkill("smart-account", "1.1.0", "Smart account", "Checks the trust anchors of an ERC-4337 account.", ["ERC-4337 v0.6, v0.7 and v0.8 accounts", "Safe"], ["code.source-match", "account.entry-point", "control.owner", "upgrade.locked", "upgrade.delay"]),
  defineSkill("nft-collection", "1.0.0", "NFT collection", "Checks whether a collection can grow, swap its art or be taken over after you mint.", ["ERC-721", "ERC-721A", "ERC-1155"], ["code.source-match", "nft.supply-capped", "nft.metadata-frozen", "control.owner", "control.roles", "upgrade.locked", "upgrade.delay", "assets.no-admin-exit", "code.permanent"]),
];

export const findSkill = (id: string): Skill | undefined => SKILLS.find((skill) => skill.id === id);
export const manifestOf = ({ hash: _hash, key: _key, ...manifest }: Skill): SkillManifest => manifest;
