import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import wrapper from "solc/wrapper";

// Runs in its own process so a heavy or hostile compile can be killed without touching the caller.
const [compilerPath] = process.argv.slice(2);
const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
const require = createRequire(import.meta.url);
const soljson = { exports: {} as Record<string, unknown> };
new Function("module", "exports", "require", "__dirname", "__filename", readFileSync(compilerPath!, "utf8"))(soljson, soljson.exports, require, "/", compilerPath);
const output = wrapper(soljson.exports).compile(Buffer.concat(chunks).toString("utf8"));
process.stdout.write(output, () => process.exit(0));
