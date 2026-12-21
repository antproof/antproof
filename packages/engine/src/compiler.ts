import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { StandardInput } from "./types.ts";

const BINARIES = "https://binaries.soliditylang.org/bin";
const cacheDir = () => process.env.SOLC_CACHE_DIR ?? join(homedir(), ".cache", "antproof-solc");
const COMPILE_TIMEOUT_MS = 90_000;
const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;

const listSchema = z.object({ builds: z.array(z.object({ path: z.string(), longVersion: z.string(), sha256: z.string() })) });
let buildList: Promise<z.infer<typeof listSchema>["builds"]> | undefined;

function loadBuilds() {
  buildList ??= fetch(`${BINARIES}/list.json`, { signal: AbortSignal.timeout(20_000) })
    .then((r) => r.json())
    .then((d) => listSchema.parse(d).builds)
    .catch((error) => {
      buildList = undefined;
      throw error;
    });
  return buildList;
}

const sha256 = (data: Buffer) => `0x${createHash("sha256").update(data).digest("hex")}`;

async function compilerFile(version: string): Promise<string> {
  const wanted = version.replace(/^v/, "");
  const build = (await loadBuilds()).find((b) => b.longVersion === wanted);
  if (!build) throw new Error(`Compiler ${version} is not a published solc build`);
  const file = join(cacheDir(), build.path);
  if (existsSync(file) && sha256(await readFile(file)) === build.sha256) return file;
  await mkdir(cacheDir(), { recursive: true });
  const data = Buffer.from(await (await fetch(`${BINARIES}/${build.path}`, { signal: AbortSignal.timeout(60_000) })).arrayBuffer());
  if (sha256(data) !== build.sha256) throw new Error(`Checksum mismatch for ${build.path}`);
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, data);
  await rename(temp, file);
  return file;
}

export type AstNode = { id: number; nodeType: string; [key: string]: unknown };
export type CompiledContract = {
  evm?: {
    bytecode?: { object: string };
    deployedBytecode?: { object: string; immutableReferences?: Record<string, { start: number; length: number }[]> };
  };
  abi?: unknown[];
};
export type CompileOutput = {
  errors?: { severity: string; formattedMessage?: string; message: string }[];
  contracts?: Record<string, Record<string, CompiledContract>>;
  sources?: Record<string, { ast?: AstNode }>;
};

const childPath = () => fileURLToPath(new URL(import.meta.url.endsWith(".ts") ? "./compile-child.ts" : "./compile-child.mjs", import.meta.url));

export async function compileSolidity(version: string, input: StandardInput): Promise<CompileOutput> {
  const compiler = await compilerFile(version);
  const { compilationTarget: _ignored, ...settings } = input.settings;
  const payload = JSON.stringify({
    language: input.language,
    sources: input.sources,
    settings: { ...settings, outputSelection: { "*": { "": ["ast"], "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object", "evm.deployedBytecode.immutableReferences"] } } },
  });
  const script = childPath();
  const args = ["--max-old-space-size=1024", "--stack-size=4000", ...(script.endsWith(".ts") ? ["--import", "tsx"] : []), script, compiler];
  return new Promise((resolve, reject) => {
    // The child gets no inherited environment, so secrets never reach third-party source.
    const child = spawn(process.execPath, args, { env: { PATH: process.env.PATH ?? "", NODE_ENV: "production" }, stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    let bytes = 0;
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), COMPILE_TIMEOUT_MS);
    child.stdout.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > MAX_OUTPUT_BYTES) child.kill("SIGKILL");
      else out.push(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => (stderr = (stderr + chunk).slice(-2000)));
    child.stdin.on("error", () => {});
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(`Compiler exited with ${code ?? "a timeout"}: ${stderr.slice(-300)}`));
      try {
        resolve(JSON.parse(Buffer.concat(out).toString("utf8")) as CompileOutput);
      } catch (error) {
        reject(error as Error);
      }
    });
    child.stdin.end(payload);
  });
}
