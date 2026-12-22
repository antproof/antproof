import { chainName } from "@/lib/format";
import { getServer } from "@/lib/server";
import { getVerification } from "@/lib/verification";
import { Hash } from "./address";

const ROLES = {
  recorder: ["Proof recorder", "Stores each proof digest with its block, skill hash and submitter. Labels official and community records apart."],
  registry: ["Skill registry", "Publishes the content hash of every skill version. A published hash can never be replaced."],
  timelock: ["Upgrade timelock", "Holds admin rights over both proxies and makes every upgrade wait in public."],
} as const;

export async function ContractList() {
  const { deployment } = getServer();
  const rows = await Promise.all((["recorder", "registry", "timelock"] as const).map(async (key) => ({ key, ...deployment.contracts[key], verified: await getVerification(deployment.contracts[key]) })));
  return (
    <ul className="panel divide-y divide-line overflow-hidden">
      {rows.map(({ key, name, address, implementation, verified }) => (
        <li key={key} className="grid grid-cols-1 gap-x-8 gap-y-4 p-6 sm:p-8 lg:grid-cols-[1.1fr_1.4fr] lg:p-10">
          <div><h3 className="text-[28px] leading-none">{ROLES[key][0]}</h3><p className="mt-0.5 font-mono text-[13px] text-accent-ink">{name}</p><p className="mt-2 text-ink-2">{ROLES[key][1]}</p></div>
          <dl className="grid grid-cols-1 content-start gap-x-6 gap-y-1 text-sm sm:grid-cols-[120px_1fr] [&>dt]:pt-1 [&>dt]:text-ink-3">
            <dt>{implementation ? "Proxy" : "Address"}</dt><dd><Hash value={address} chainId={deployment.chainId} full /></dd>
            {implementation && <><dt>Implementation</dt><dd><Hash value={implementation} chainId={deployment.chainId} full /></dd></>}
            <dt>Network</dt><dd className="pt-1">{chainName(deployment.chainId)}, {deployment.chainId}</dd>
            <dt>Explorer source</dt><dd className="pt-1">{verified ? <span className="font-medium text-pass-ink">Verified and published</span> : <span className="text-ink-2">Verification in progress</span>}</dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}
