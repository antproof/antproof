import type { ReactNode } from "react";

export type Doc = { slug: string; title: string; note: string; group: "Start" | "Understand" | "Build"; body: (ctx: { url: string }) => ReactNode };
const Code = ({ children }: { children: string }) => <pre tabIndex={0}>{children}</pre>;

export const DOCS: Doc[] = [
  {
    slug: "quickstart", group: "Start", title: "Check your first contract", note: "From address to evidence in under a minute.",
    body: () => <>
      <ol><li>Copy a contract address from your wallet, Pons or an explorer.</li><li>Paste it on the home page and pick the network it lives on.</li><li>Pick a rule pack. Pons token fits launches, Token core fits any other ERC-20, Control surface fits everything else.</li><li>Read the verdicts. Each one opens to the function, storage slot or call result behind it.</li></ol>
      <h2>Put it onchain</h2><p>Press Record onchain and confirm in your wallet. ANTPROOF signs the result for your address, and your transaction writes the digest to AntProofRecorder. You pay network gas and nothing else.</p>
      <h2>Come back later</h2><p>Owners sell, proxies upgrade and roles move. Check again from the contract page and compare any two blocks side by side, or set a <a href="/watches">watch</a> and get a webhook when something moves.</p>
    </>,
  },
  {
    slug: "pons", group: "Start", title: "Reading a Pons launch", note: "What the Pons token pack asks, and why buyers care.",
    body: () => <>
      <p>Pons deploys every token from a factory. The pack first asks the factory whether it created the address. A copy with the same name and ticker does not pass that rule.</p>
      <h2>The questions that follow</h2><ul><li>Can anyone create new tokens after launch?</li><li>Does a single key own the contract?</li><li>Can the code be replaced?</li><li>Can transfers be paused or blocked for one wallet?</li><li>Can fees or limits be raised later?</li></ul>
      <h2>Verdicts are not market data</h2><p>Price, liquidity and holder counts describe a market. A rule describes what the code allows. The two are kept apart, so a verdict never moves because a chart did.</p>
    </>,
  },
  {
    slug: "verdicts", group: "Understand", title: "What each verdict means", note: "Five answers, and the evidence each one needs.",
    body: () => <>
      <dl><dt>Pass</dt><dd>The evidence shows the rule holds at the inspected block.</dd><dt>Fail</dt><dd>The evidence shows a path that breaks the rule, and names it.</dd><dt>Unknown</dt><dd>The evidence stops short of an answer. Missing source, a role held in another contract and an unfamiliar pattern all end here.</dd><dt>Not applicable</dt><dd>The rule has no subject, such as an upgrade delay on a contract that cannot be upgraded.</dd><dt>Read error</dt><dd>The node did not answer. Run the check again.</dd></dl>
      <h2>A fail is a fact, not an accusation</h2><p>Regulated stablecoins and tokenized stocks can mint and pause by design. The rule tells you the power exists and who holds it. Whether you accept that is your call.</p>
      <h2>Scope of a proof</h2><p>A proof fixes three things: what was checked, by which rules, at which block. State can move in the next block, which is why every page carries a recheck.</p>
    </>,
  },
  {
    slug: "source", group: "Understand", title: "How source is matched", note: "Recompile, compare, and account for every byte.",
    body: () => <>
      <ol><li>The published standard JSON input is fetched from Blockscout or Sourcify.</li><li>The exact solc build it names is downloaded from soliditylang.org and checked against its published sha256.</li><li>The contract is compiled in an isolated process.</li><li>Runtime code is compared with the chain after masking immutables. Creation code is compared with constructor arguments removed.</li></ol>
      <h2>Exact, or same code</h2><p>Solidity appends a metadata hash to the bytecode. If everything matches including that hash, the match is exact. If only the metadata differs, the code is the same and a comment or file path changed.</p>
      <h2>Statuses</h2><dl><dt>Exact match</dt><dd>Source and deployed code agree.</dd><dt>Verified, upgradeable</dt><dd>They agree today, and an authority can swap the implementation.</dd><dt>Mismatch</dt><dd>The source compiles to different code.</dd><dt>Unchecked</dt><dd>Source is public in a language or version the recompiler does not cover.</dd><dt>No published source</dt><dd>Neither provider has it. Bytecode and storage rules still run.</dd></dl>
    </>,
  },
  {
    slug: "schema", group: "Understand", title: "Proof schema", note: "The exact fields that go onchain and how to rebuild the digest.",
    body: ({ url }) => <>
      <p>AntProofRecorder stores the submitter, time, label and result digest. The full struct is emitted in ProofRecorded.</p>
      <Code>{`struct Proof {
  address target;          // contract that was checked
  uint64  targetChainId;   // 4663 or 46630
  uint64  inspectedBlock;  // block every read used
  bytes32 skillKey;        // keccak256(abi.encode(id, version))
  bytes32 skillHash;       // content hash of the rule pack
  bytes32 analyzer;        // analyzer version
  bytes32 sourceHash;      // published source input
  bytes32 runtimeHash;     // deployed code
  bytes32 resultDigest;    // keccak256 of the result JSON
  uint40  verdicts;        // five uint8 counts
}`}</Code>
      <h2>Rebuild the digest</h2><p>The result is JSON with sorted keys and no whitespace. The raw endpoint returns those exact bytes.</p>
      <Code>{`curl -s ${url}/api/v1/checks/<id>/result | cast keccak`}</Code>
      <h2>Who can write</h2><p>An official proof needs an EIP-712 signature from the ANTPROOF attester, bound to the submitting wallet and valid for 15 minutes. A community proof needs no signature and always carries the community label. The skill hash has to be active in AntProofRegistry for an official proof.</p>
    </>,
  },
  {
    slug: "recheck", group: "Understand", title: "Rechecks and changes", note: "How two blocks are compared.",
    body: () => <>
      <p>A recheck runs the same skill at the current block. These fields are compared: runtime code, implementation, proxy admin, upgrade authority, owner, role holders, source status and every verdict.</p>
      <p>A difference is stored with both values and shows up in the feed, on the contract page and in webhooks. If nothing moved, the page says so and names both blocks.</p>
    </>,
  },
  {
    slug: "mcp", group: "Build", title: "MCP server", note: "Connect any client over streamable HTTP.",
    body: ({ url }) => <>
      <Code>{`${url}/mcp`}</Code><p>The endpoint is stateless and needs no key. Setup for each client is on the <a href="/agents">agents page</a>.</p>
      <h2>The order that works</h2><ol><li>inspect_contract, to learn what the address is.</li><li>verify_source, to know whether source counts as evidence.</li><li>run_rule_check, with the skill that fits.</li><li>read_proof or recheck_proof, to work with the onchain record.</li></ol>
      <h2>Read only by design</h2><p>No tool signs, sends or asks for a key. Recording a proof happens on the website, in your own wallet. Skills are also available as MCP resources and prompts, each with its version and hash.</p>
      <p>Rule checks are limited to 12 per minute for each client.</p>
    </>,
  },
  {
    slug: "api", group: "Build", title: "API and SDK", note: "Everything on this site, as JSON.",
    body: ({ url }) => <>
      <h2>Endpoints</h2><dl><dt>POST /api/v1/checks</dt><dd>Start a check. Body: chainId, address, skill.</dd><dt>GET /api/v1/checks/:id</dt><dd>Status, verdicts and evidence.</dd><dt>GET /api/v1/checks/:id/result</dt><dd>Raw bytes behind the digest.</dd><dt>GET /api/v1/proofs/:id</dt><dd>Proof by id or transaction hash.</dd><dt>GET /api/v1/contracts/:chainId/:address</dt><dd>History, changes and proofs of one contract.</dd><dt>GET /api/v1/compare?before=&amp;after=</dt><dd>Changes between two checks.</dd><dt>GET /api/v1/feed</dt><dd>Latest activity.</dd><dt>GET /api/v1/skills</dt><dd>Rule packs with hashes.</dd><dt>GET /api/v1/official</dt><dd>ANTPROOF contract addresses.</dd></dl>
      <Code>{`curl -s ${url}/api/v1/checks \\
  -H 'content-type: application/json' \\
  -d '{"chainId":4663,"address":"0x90851e72e9AaabDF4C0EF799C9d4713D56Eb1385","skill":"control-surface"}'`}</Code>
      <h2>SDK</h2><p>One ES module with types in the source, for browsers, Node, Deno and Bun. <a href="/antproof-sdk.js" download>Download antproof-sdk.js</a>.</p>
      <Code>{`import { createAntproof } from "./antproof-sdk.js";

const antproof = createAntproof({ baseUrl: "${url}" });
const check = await antproof.check({ chainId: 4663, address: "0x…" });

for (const rule of check.result.rules) {
  console.log(rule.verdict, rule.title);
}
console.log(await antproof.verifyDigest(check.id, check.digest));`}</Code>
    </>,
  },
  {
    slug: "webhooks", group: "Build", title: "Webhooks", note: "Signed events when a watched contract changes.",
    body: () => <>
      <p>Each event is an HTTPS POST. Failed deliveries are retried with growing gaps.</p>
      <Code>{`x-antproof-timestamp: 1782000000
x-antproof-signature: sha256=<hex>`}</Code>
      <h2>Verify the signature</h2><Code>{`import { createHmac, timingSafeEqual } from "node:crypto";

function verify(secret, timestamp, rawBody, header) {
  const mac = createHmac("sha256", secret)
    .update(timestamp + "." + rawBody)
    .digest("hex");
  const expected = Buffer.from("sha256=" + mac);
  const given = Buffer.from(header);
  return expected.length === given.length
    && timingSafeEqual(expected, given);
}`}</Code>
      <p>Compare the timestamp with your clock and drop anything older than five minutes. The signing secret is on your watch card.</p>
    </>,
  },
  {
    slug: "community", group: "Build", title: "Community proofs", note: "Publish a result from your own analyzer run.",
    body: () => <>
      <ol><li>Produce an antproof.result/1 document, for example from the raw result endpoint or your own runner.</li><li>Paste it on the <a href="/submit">submit page</a> and record the digest from your wallet.</li><li>An independent run of the same skill starts, and the proof page shows whether the verdicts agree.</li></ol>
      <p>The attached result has to hash to the recorded digest, so it cannot be swapped after the fact.</p>
    </>,
  },
  {
    slug: "security", group: "Understand", title: "Security and privacy", note: "What the site can touch and what it stores.",
    body: () => <>
      <h2>Reading needs no wallet</h2><p>Checks read public chain state. A wallet is used for four things: recording a proof or receipt, signing in to manage watches, submitting a project and deploying from the workbench.</p>
      <h2>What is stored</h2><p>Checked addresses, results and onchain events. For watches, your wallet address, interval and webhook URL. Workbench drafts and receipt text stay in your browser.</p>
      <h2>Third-party source is untrusted</h2><p>Published source is compiled in a separate process with no access to keys, with time and memory limits. Compiler builds are verified by checksum before they run.</p>
      <h2>Upgrades are public</h2><p>The recorder and registry are UUPS proxies owned by a timelock. An upgrade is scheduled onchain first and becomes executable after the delay shown on the <a href="/official">official page</a>.</p>
    </>,
  },
];
