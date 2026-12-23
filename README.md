<p align="center">
  <img src=".github/assets/banner.png" alt="ANTPROOF: Check the rules. Record the proof." width="100%" />
</p>

<p align="center">
  <a href="https://antproof.tech"><b>antproof.tech</b></a> ·
  <a href="https://testnet.antproof.tech">Testnet</a> ·
  <a href="https://antproof.tech/docs">Docs</a> ·
  <a href="https://x.com/AntProofTech">@AntProofTech</a>
</p>

<p align="center">
  <img alt="Robinhood Chain" src="https://img.shields.io/badge/Robinhood%20Chain-4663-d66f47?style=flat-square" />
  <img alt="Contracts verified" src="https://img.shields.io/badge/contracts-verified-2f7d4f?style=flat-square" />
  <img alt="UUPS behind timelock" src="https://img.shields.io/badge/upgrades-24h%20timelock-111111?style=flat-square" />
  <img alt="MCP server" src="https://img.shields.io/badge/MCP-7%20read--only%20tools-111111?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/license-Apache--2.0-111111?style=flat-square" />
</p>

---

**Every token has a story. The bytecode is the only part that can't lie.**

ANTPROOF reads a deployed contract on Robinhood Chain and answers the questions you'd ask before aping in: *Can anyone mint more? Who holds the keys? Can trading be switched off? Can the code be swapped out from under you?* Each answer is a verdict backed by evidence pulled straight from chain state, pinned to the block it was read at.

Then it goes one step further. The result is hashed, and that digest can be written onchain to **AntProofRecorder**. Anyone, any time, can rebuild the hash from the raw result and prove nothing was edited after the fact.

> Check the rules. Record the proof.

## Why it exists

A launch tweet, a Telegram pin and a nice website are all claims. A contract is a set of rules. ANTPROOF turns those rules into plain answers:

- **Evidence, not vibes.** Every verdict ships with the storage slots, roles, selectors and source lines behind it.
- **PASS, FAIL or UNKNOWN, honestly.** If the engine can't prove something, it says `UNKNOWN` and explains why. No guess dressed up as a green check.
- **Rules, not market data.** Price, liquidity and holder counts never move a verdict. A rule describes what the code allows, nothing else.
- **A receipt that outlives the website.** Proofs live onchain, signed, versioned and bound to the exact skill that produced them.

## How it works

```mermaid
flowchart LR
    A[Contract address] --> B[Inspect<br/>proxy, owner, roles, bytecode]
    B --> C[Source match<br/>recompile and compare]
    C --> D[Skill<br/>versioned rule set]
    D --> E[Verdicts + evidence<br/>at block N]
    E --> F[keccak256 digest]
    F --> G[(AntProofRecorder<br/>onchain proof)]
    G -. recheck .-> D
```

1. **Inspect.** Account kind, EIP-1967 / beacon / UUPS layout, implementation, owner, role holders and token metadata at the latest block.
2. **Match source.** Published Solidity is recompiled in an isolated worker and compared byte for byte with what's deployed: an exact match, the same code with different metadata, or a mismatch.
3. **Run a skill.** A skill is a named, versioned bundle of rules. Its content hash is registered in **AntProofRegistry**, so you always know which ruleset judged a contract.
4. **Record.** Hit *Record onchain*. An official proof carries an EIP-712 signature from the ANTPROOF attester, bound to your wallet and valid for 15 minutes; your transaction writes the digest. You pay network gas and nothing else.
5. **Recheck.** Owners sell, proxies upgrade, roles move. Run the same skill again and diff any two checks field by field, or set a watch and get a signed webhook the moment something changes.

## Skills and rules

| Skill | Version | What it answers |
| --- | --- | --- |
| `token-core` | 1.1.0 | Supply, ownership, transfer controls and upgrade rights of any fungible token |
| `pons-token` | 1.1.0 | Everything in `token-core`, plus whether an official Pons factory launched it |
| `control-surface` | 1.1.0 | Who can change, upgrade or empty a contract (Ownable, AccessControl, Safe, Timelock) |
| `smart-account` | 1.1.0 | Trust anchors of an ERC-4337 account (v0.6, v0.7, v0.8) |
| `source-match` | 1.0.0 | Whether the published source is the deployed code (Solidity 0.4.12+) |
| `nft-collection` | 1.0.0 | Whether an ERC-721 or ERC-1155 collection can grow past its cap, swap its metadata or be taken over |

<details>
<summary><b>All 14 rules</b></summary>

| Rule | Passes when |
| --- | --- |
| `code.source-match` | Published source is the deployed code |
| `supply.fixed` | Supply cannot grow |
| `control.owner` | No single key owns the contract |
| `control.roles` | No wallet holds a privileged role |
| `upgrade.locked` | Code cannot be replaced |
| `upgrade.delay` | Upgrades wait in public |
| `transfer.open` | Transfers cannot be switched off |
| `fees.locked` | Transfer fees and limits are locked |
| `assets.no-admin-exit` | No privileged asset withdrawal |
| `code.permanent` | Contract cannot self-destruct |
| `account.entry-point` | Smart account trusts a canonical EntryPoint |
| `pons.launch` | Launched by a Pons factory |
| `nft.supply-capped` | Collection size has a hard cap |
| `nft.metadata-frozen` | Metadata cannot be swapped |

Every rule carries its own question and a written limitation, both shown next to the verdict.

</details>

## Onchain contracts

The same addresses on Robinhood Chain mainnet (4663) and testnet (46630). Registry and Recorder are UUPS proxies owned by **AntProofTimelock**: any upgrade is scheduled onchain first and waits out a public delay (24 hours on mainnet, 1 hour on testnet).

| Contract | Role | Address |
| --- | --- | --- |
| **AntProofRegistry** | Active skill hashes and publisher roles | [`0x0D01810d28aE44081bD33297b55955A23d09FC3a`](https://robinhoodchain.blockscout.com/address/0x0D01810d28aE44081bD33297b55955A23d09FC3a) |
| **AntProofRecorder** | Stores official and community proofs | [`0xE58a2cFF83de1886227aA65C4517Ca931dC3404F`](https://robinhoodchain.blockscout.com/address/0xE58a2cFF83de1886227aA65C4517Ca931dC3404F) |
| **AntProofTimelock** | Owns both proxies, enforces the upgrade delay | [`0xfAd8ff1A964bc1e7DdFF2c89A7c1BB22DB53633F`](https://robinhoodchain.blockscout.com/address/0xfAd8ff1A964bc1e7DdFF2c89A7c1BB22DB53633F) |

All three are verified on the explorer. Testnet: [explorer.testnet.chain.robinhood.com](https://explorer.testnet.chain.robinhood.com/address/0xE58a2cFF83de1886227aA65C4517Ca931dC3404F).

## Build on it

### REST API

Public, read-only, JSON. Base URL `https://antproof.tech/api/v1`.

```bash
# Start a check
curl -X POST https://antproof.tech/api/v1/checks \
  -H 'content-type: application/json' \
  -d '{"chainId":4663,"address":"0x...","skill":"token-core"}'

# Read it back, then fetch the exact bytes behind the digest
curl https://antproof.tech/api/v1/checks/<id>
curl https://antproof.tech/api/v1/checks/<id>/result
```

Also available: `proofs`, `compare`, `contracts/{chainId}/{address}`, `skills`, `feed`, `stats`, `network` and more. Full reference at [antproof.tech/docs](https://antproof.tech/docs).

### SDK

One typed ES module for browsers, Node, Deno and Bun. Download it from [antproof.tech/antproof-sdk.js](https://antproof.tech/antproof-sdk.js).

```ts
import { createAntproof } from "./antproof-sdk.js";

const antproof = createAntproof({ baseUrl: "https://antproof.tech" });
const check = await antproof.check({ chainId: 4663, address: "0x..." });

for (const rule of check.result.rules) console.log(rule.verdict, rule.title);
console.log(await antproof.verifyDigest(check.id, check.digest)); // true
```

### MCP for agents

Point any MCP client at `https://antproof.tech/mcp`. Seven tools, all read-only: no tool signs, sends or asks for a key.

`list_skills` · `inspect_contract` · `verify_source` · `run_rule_check` · `get_check` · `read_proof` · `recheck_proof`

### Webhooks

Watch a contract and receive an HTTPS POST whenever its rules change, signed with `x-antproof-signature: sha256=<hex>` and retried with growing gaps on failure.

## Repository

```
antproof/
├── contracts/          AntProofRegistry, AntProofRecorder, AntProofTimelock (Hardhat)
├── packages/
│   ├── engine/         bytecode, source matching, call graph, rules and skills
│   ├── protocol/       ABIs, EIP-712 types, deployment files
│   ├── db/             Prisma schema and migrations
│   └── sdk/            typed client for the public API
├── apps/
│   ├── web/            Next.js site, REST API and MCP server
│   └── worker/         check queue, event indexer, watches, webhooks
└── ops/                systemd units and proxy configuration
```

**Stack:** TypeScript · Next.js · viem · Solidity + OpenZeppelin UUPS · Prisma + Postgres · Turborepo · three.js

## Run it locally

Needs Node 22+, pnpm, Docker and Foundry.

```bash
pnpm install
docker run -d --name antproof-pg -p 127.0.0.1:55440:5432 \
  -e POSTGRES_USER=antproof -e POSTGRES_PASSWORD=antproof -e POSTGRES_DB=antproof \
  postgres:17-alpine
cp .env.example .env            # fill in the values
./scripts/local-stack.sh        # forks testnet, deploys the contracts, runs the worker
pnpm --filter @antproof/web dev
```

### Test

```bash
pnpm test                           # unit tests for contracts, engine, SDK, worker and web
pnpm --filter @antproof/web e2e     # end-to-end, against the local stack
```

### Release

`main` is the working branch. A push to `testnet` or `mainnet` builds one release archive in GitHub Actions; `scripts/deploy.sh` uploads it, runs migrations, switches the release and rolls back on its own if the health check fails.

## Contributing

Found a contract ANTPROOF reads wrong? That's the most useful report there is: open a [verdict report](https://github.com/antproof/antproof/issues/new?template=verdict.yml). Rule ideas, fixes and tests are welcome too; start with [CONTRIBUTING.md](CONTRIBUTING.md). Security bugs go through a [private advisory](SECURITY.md).

## License

[Apache-2.0](LICENSE)
