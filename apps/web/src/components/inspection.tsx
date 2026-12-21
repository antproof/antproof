import { describeActor, type AnalysisResult, type SourceReport } from "@antproof/engine/client";
import type { ReactNode } from "react";
import { chainName, count, SOURCE_LABEL, when } from "@/lib/format";
import { Hash } from "./address";
import { Facts, SourceTag } from "./ui";

const PROXY: Record<string, string> = { transparent: "Transparent proxy", uups: "UUPS proxy", beacon: "Beacon proxy", minimal: "Minimal clone", safe: "Safe account", diamond: "Diamond", custom: "Custom proxy" };
const MATCH: Record<SourceReport["runtimeMatch"], string> = { exact: "Exact, metadata included", code: "Same code, different metadata", none: "Different", unchecked: "Not compared" };

export function InspectionPanel({ result }: { result: AnalysisResult }) {
  const { inspection: i, chainId, block } = result;
  const supply = i.token && Number(BigInt(i.token.totalSupply) / 10n ** BigInt(i.token.decimals));
  const rows: ([string, ReactNode] | false)[] = [
    ["Contract", <Hash key="a" value={result.target} chainId={chainId} />],
    ["Network", `${chainName(chainId)}, ${chainId}`],
    ["Block", <Hash key="b" value={block.number} chainId={chainId} kind="block" />],
    ["Block time", when(new Date(block.timestamp * 1000))],
    !!supply && ["Total supply", count(supply)],
    i.proxy.kind !== "none" && ["Structure", PROXY[i.proxy.kind] ?? i.proxy.kind],
    !!i.proxy.implementation && ["Implementation", <Hash key="i" value={i.proxy.implementation} chainId={chainId} />],
    !!i.proxy.authority && ["Upgrade authority", describeActor(i.proxy.authority)],
    !!i.owner && ["Owner", describeActor(i.owner)],
    i.roles.holders.length > 0 && ["Role holders", count(i.roles.holders.length)],
    i.runtimeBytes > 0 && ["Deployed code", `${count(i.runtimeBytes)} bytes`],
  ];
  return <Facts rows={rows.filter((r): r is [string, ReactNode] => !!r)} />;
}

export function SourcePanel({ report, title }: { report: SourceReport; title: string }) {
  const rows: ([string, ReactNode] | false)[] = [
    !!report.contractName && ["Name", report.contractName],
    !!report.compilerVersion && ["Compiler", <span key="c" className="font-mono text-[13px]">{report.compilerVersion}</span>],
    !!report.optimizer && ["Optimizer", report.optimizer],
    !!report.evmVersion && ["EVM target", report.evmVersion],
    report.runtimeMatch !== "unchecked" && ["Runtime code", MATCH[report.runtimeMatch]],
    report.creationMatch !== "unchecked" && ["Creation code", MATCH[report.creationMatch]],
    !!report.sourceHash && ["Source hash", <Hash key="s" value={report.sourceHash} />],
    ["Deployed hash", <Hash key="d" value={report.deployedRuntimeHash} />],
  ];
  return (
    <div>
      <div className="flex items-center justify-between gap-3"><h3 className="text-lg">{title}</h3><SourceTag status={report.status} /></div>
      <p className="mt-2 text-sm text-ink-2">{report.note || SOURCE_LABEL[report.status]}</p>
      <div className="mt-2 text-sm"><Facts rows={rows.filter((r): r is [string, ReactNode] => !!r)} /></div>
    </div>
  );
}
