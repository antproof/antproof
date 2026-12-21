// Runs the official solc build off the main thread, after checking its published sha256.
const BIN = "https://binaries.soliditylang.org/bin/";
const OPENZEPPELIN = "https://cdn.jsdelivr.net/npm/@openzeppelin/contracts@5.6.1/";
const PREFIX = "@openzeppelin/contracts/";
let ready;

async function load(build) {
  const bytes = await (await fetch(BIN + build.path)).arrayBuffer();
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if ("0x" + digest !== build.sha256) throw new Error("The compiler download did not match its published checksum.");
  const url = URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
  importScripts(url);
  URL.revokeObjectURL(url);
  const soljson = self.Module;
  if (!soljson.calledRun) await new Promise((resolve) => { soljson.onRuntimeInitialized = resolve; });
  return soljson.cwrap("solidity_compile", "string", ["string", "number", "number"]);
}

async function collect(sources) {
  const pending = Object.keys(sources);
  while (pending.length) {
    const path = pending.pop();
    for (const [, target] of sources[path].content.matchAll(/^\s*import\s+(?:[^"';]*?from\s+)?["']([^"']+)["']/gm)) {
      const resolved = target.startsWith(".") ? new URL(target, "file:///" + path).pathname.slice(1) : target;
      if (sources[resolved]) continue;
      if (!resolved.startsWith(PREFIX)) throw new Error(`Cannot import ${target}. The workbench resolves @openzeppelin/contracts.`);
      const response = await fetch(OPENZEPPELIN + resolved.slice(PREFIX.length));
      if (!response.ok) throw new Error(`OpenZeppelin 5.6.1 has no file ${resolved}.`);
      sources[resolved] = { content: await response.text() };
      pending.push(resolved);
    }
  }
  return sources;
}

self.onmessage = async ({ data: { id, source, build } }) => {
  try {
    ready ??= load(build).catch((error) => { ready = undefined; throw error; });
    const [compile, sources] = await Promise.all([ready, collect({ "Contract.sol": { content: source } })]);
    const input = { language: "Solidity", sources, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } } } };
    const output = JSON.parse(compile(JSON.stringify(input), 0, 0));
    self.postMessage({ id, contracts: output.contracts?.["Contract.sol"] ?? {}, errors: output.errors ?? [], input });
  } catch (error) {
    self.postMessage({ id, failure: error.message });
  }
};
