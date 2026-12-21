"use client";
import { solidity } from "@replit/codemirror-lang-solidity";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { Hammer, Rocket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isAddress, type Abi, type AbiParameter, type Hex } from "viem";
import { useAccount, useDeployContract, usePublicClient, useSwitchChain } from "wagmi";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { post } from "@/lib/client-api";
import { count } from "@/lib/format";
import { TEMPLATES } from "@/lib/templates";
import { Hash } from "./address";
import { Ant } from "./logo";
import { useSite, useTheme } from "./providers";
import { Button, cx } from "./ui";
import { walletError } from "./use-record";

const SOLC = { path: "soljson-v0.8.28+commit.7893614a.js", longVersion: "0.8.28+commit.7893614a", sha256: "0x72ef580a6ec5943130028e5294313f24e9435520acc89f8c9dbfd0139d9ae146" };
const EXTENSIONS = [solidity, EditorView.contentAttributes.of({ "aria-label": "Solidity source", tabindex: "0" })];
const DRAFT = "antproof-draft";
type Artifact = { abi: Abi; evm: { bytecode: { object: string }; deployedBytecode: { object: string } } };
type Issue = { severity: string; formattedMessage: string };
type Output = { id: number; contracts?: Record<string, Artifact>; errors?: Issue[]; input?: unknown; failure?: string };
type Deployed = { address: string; name: string; source: "publishing" | "published" | "failed" };

function parseArgument(input: AbiParameter, raw: string): unknown {
  const text = raw.trim();
  if (/\]$|^tuple/.test(input.type)) return JSON.parse(text) as unknown;
  if (/^u?int/.test(input.type)) return BigInt(text.replace(/[_,]/g, ""));
  if (input.type === "bool") return text === "true";
  if (input.type === "address" && !isAddress(text)) throw new Error(`${input.name || "Address"} is not a valid address.`);
  return input.type === "string" ? raw : text;
}

export default function Workbench() {
  const site = useSite();
  const { theme } = useTheme();
  const router = useRouter();
  const { address, chainId } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { switchChainAsync } = useSwitchChain();
  const { deployContractAsync } = useDeployContract();
  const client = usePublicClient();
  const [source, setSource] = useState(() => localStorage.getItem(DRAFT) ?? TEMPLATES[0].source);
  const [output, setOutput] = useState<Output | null>(null);
  const [compiled, setCompiled] = useState("");
  const [compiling, setCompiling] = useState(false);
  const [picked, setPicked] = useState("");
  const [args, setArgs] = useState<string[]>([]);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deployed, setDeployed] = useState<Deployed | null>(null);
  const worker = useRef<Worker | null>(null);
  const job = useRef(0);

  useEffect(() => () => worker.current?.terminate(), []);
  useEffect(() => {
    const id = setTimeout(() => localStorage.setItem(DRAFT, source), 400);
    return () => clearTimeout(id);
  }, [source]);

  const compile = () => {
    worker.current ??= new Worker("/solc-worker.js");
    const id = ++job.current;
    setCompiling(true);
    setError(null);
    setDeployed(null);
    worker.current.onmessage = ({ data }: MessageEvent<Output>) => {
      if (data.id !== job.current) return;
      setCompiling(false);
      setOutput(data);
      setCompiled(source);
      const names = Object.keys(data.contracts ?? {}).filter((n) => data.contracts![n]!.evm.bytecode.object);
      setPicked(names.at(-1) ?? "");
      setArgs([]);
    };
    worker.current.onerror = () => {
      setCompiling(false);
      setOutput({ id, failure: "The compiler could not start. Check your connection and compile again." });
    };
    worker.current.postMessage({ id, source, build: SOLC });
  };

  const artifact = output?.contracts?.[picked];
  const ctor = artifact?.abi.find((item) => item.type === "constructor");
  const inputs = ctor?.inputs ?? [];
  const names = Object.keys(output?.contracts ?? {}).filter((n) => output!.contracts![n]!.evm.bytecode.object);
  const stale = !!output && compiled !== source;
  const size = artifact ? artifact.evm.deployedBytecode.object.length / 2 : 0;

  const deploy = async () => {
    if (!artifact) return;
    if (!address) return openConnectModal?.();
    setError(null);
    try {
      const values = inputs.map((input, i) => parseArgument(input, args[i] ?? ""));
      if (chainId !== site.chainId) await switchChainAsync({ chainId: site.chainId });
      setStage("Confirm in wallet");
      const hash = await deployContractAsync({ abi: artifact.abi, bytecode: `0x${artifact.evm.bytecode.object}` as Hex, args: values as never });
      setStage("Waiting for block");
      const receipt = await client!.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success" || !receipt.contractAddress) throw new Error("The constructor reverted.");
      const target = receipt.contractAddress;
      setDeployed({ address: target, name: picked, source: "publishing" });
      const published = await post("/api/v1/publish", { address: target, contractName: `Contract.sol:${picked}`, compilerVersion: `v${SOLC.longVersion}`, input: output!.input }).then(() => true, () => false);
      setDeployed({ address: target, name: picked, source: published ? "published" : "failed" });
    } catch (cause) {
      setError(cause instanceof SyntaxError ? "One constructor value could not be read. Check its format." : walletError(cause));
    } finally {
      setStage(null);
    }
  };

  const check = async (target: string) => {
    const { id } = await post<{ id: string }>("/api/v1/checks?from=web", { chainId: site.chainId, address: target, skill: "token-core" });
    router.push(`/check/${id}`);
  };

  const errors = output?.errors?.filter((e) => e.severity === "error") ?? [];
  const warnings = output?.errors?.filter((e) => e.severity !== "error") ?? [];
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <div className="panel overflow-hidden">
        <div className="flex items-center gap-1 overflow-x-auto border-b border-line p-2">
          {TEMPLATES.map((t) => <button key={t.name} type="button" title={t.note} aria-pressed={source === t.source} onClick={() => setSource(t.source)} className={cx("h-9 shrink-0 rounded-lg px-3 text-sm transition-colors", source === t.source ? "bg-raised font-medium" : "text-ink-2 hover:text-ink")}>{t.name}</button>)}
          <Button tone="accent" small className="ml-auto" onClick={compile} disabled={compiling}>{compiling ? <Ant className="size-3.5" spin /> : <Hammer size={15} strokeWidth={1.75} />}{compiling ? "Compiling" : "Compile"}</Button>
        </div>
        <CodeMirror value={source} onChange={setSource} height="560px" theme={theme} extensions={EXTENSIONS} basicSetup={{ foldGutter: false }} />
      </div>
      <div className="space-y-4" aria-live="polite">
        {!output && <div className="panel halftone p-6"><h2 className="text-2xl">Compile to begin</h2><p className="mt-2 text-ink-2">{TEMPLATES.find((t) => t.source === source)?.note ?? "Your draft is saved in this browser."}</p><p className="mt-4 text-sm text-ink-3">Optimizer on, 200 runs, EVM target cancun. Imports resolve to OpenZeppelin 5.6.1.</p></div>}
        {(output?.failure ?? errors.length > 0) && <div className="panel p-5"><h2 className="text-2xl">Fix this first</h2><pre className="mt-3 max-h-[320px] overflow-auto font-mono text-[13px] whitespace-pre-wrap text-fail-ink">{output?.failure ?? errors.map((e) => e.formattedMessage).join("\n")}</pre></div>}
        {artifact && (
          <div className="panel p-5">
            <div className="flex items-center justify-between gap-3">{names.length > 1 ? <select aria-label="Contract" value={picked} onChange={(e) => { setPicked(e.target.value); setArgs([]); }} className="field w-auto">{names.map((n) => <option key={n}>{n}</option>)}</select> : <h2 className="text-2xl">{picked}</h2>}<span className="num text-sm text-ink-2">{count(size)} bytes</span></div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${Math.round((size / 24576) * 100)}% of the 24,576 byte limit`}><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (size / 24576) * 100)}%` }} /></div>
            <p className="mt-1.5 text-sm text-ink-3">{Math.max(1, Math.round((size / 24576) * 100))}% of the size limit</p>
            {inputs.map((input, i) => <label key={`${picked}-${i}`} className="mt-3 block text-sm text-ink-2">{input.name || `Argument ${i + 1}`} <span className="font-mono text-[13px] text-ink-3">{input.type}</span><input className="field mt-1 text-ink" value={args[i] ?? ""} onChange={(e) => setArgs(Object.assign([...args], { [i]: e.target.value }))} /></label>)}
            <Button tone="accent" className="mt-4 w-full" onClick={deploy} disabled={!!stage || stale}>{stage ? <Ant spin /> : <Rocket size={16} strokeWidth={1.75} />}{stale ? "Compile the latest edit" : stage ?? `Deploy to ${site.chainLabel}`}</Button>
            {error && <p role="alert" className="mt-3 text-sm text-fail-ink">{error}</p>}
          </div>
        )}
        {deployed && <div className="panel halftone rise p-5"><h2 className="text-2xl">{deployed.name} is live</h2><div className="mt-2"><Hash value={deployed.address} chainId={site.chainId} full /></div><p className="mt-2 text-ink-2">{deployed.source === "publishing" ? "Publishing the source to the explorer" : deployed.source === "published" ? "Source sent to the explorer. Verification takes a few seconds." : "The explorer did not take the source yet. The check still reads bytecode and state."}</p><Button tone="accent" className="mt-4" onClick={() => check(deployed.address)} disabled={deployed.source === "publishing"}>Check its rules</Button></div>}
        {artifact && <details className="panel p-5"><summary className="font-medium">ABI and bytecode</summary><pre className="mt-3 max-h-[260px] overflow-auto font-mono text-xs leading-5 whitespace-pre-wrap [overflow-wrap:anywhere] text-ink-2">{JSON.stringify(artifact.abi, null, 2)}{"\n\n"}0x{artifact.evm.bytecode.object}</pre></details>}
        {warnings.length > 0 && <details className="panel p-5"><summary className="font-medium">{warnings.length === 1 ? "1 compiler note" : `${warnings.length} compiler notes`}</summary><pre className="mt-3 max-h-[260px] overflow-auto font-mono text-xs whitespace-pre-wrap text-ink-2">{warnings.map((w) => w.formattedMessage).join("\n")}</pre></details>}
      </div>
    </div>
  );
}
