import { writeFileSync } from "node:fs";
import hre from "hardhat";

const names = ["AntProofRegistry", "AntProofRecorder", "AntProofTimelock"] as const;
const lines = ["// Generated from the Hardhat build by contracts/scripts/export-abi.ts."];
for (const name of names) {
  const { abi } = await hre.artifacts.readArtifact(name);
  lines.push(`export const ${name.charAt(0).toLowerCase()}${name.slice(1)}Abi = ${JSON.stringify(abi)} as const;`);
}
writeFileSync(new URL("../../packages/protocol/src/abi.ts", import.meta.url), `${lines.join("\n")}\n`);
