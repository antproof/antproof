# Security

ANTPROOF signs results and writes them onchain, so a bug here can put a false receipt in front of someone about to buy. We treat every report as a priority.

## Report a vulnerability

Use **[Report a vulnerability](https://github.com/antproof/antproof/security/advisories/new)** on this repository. It opens a private advisory that only the maintainers can see. Please don't file a public issue, PR or post for a security bug before a fix ships.

A useful report has:

- what an attacker can do, and against whom
- the steps or a proof of concept (a chain ID, contract address and check ID if it involves a verdict)
- the commit or live URL you tested

## In scope

| Area | Examples |
| --- | --- |
| Contracts | `AntProofRegistry`, `AntProofRecorder`, `AntProofTimelock` on Robinhood Chain (4663, 46630): role bypass, replayed or forged EIP-712 proofs, upgrade path around the timelock |
| Attester | Getting an official signature for a result the engine did not produce, or for another wallet |
| Engine | A contract built to earn a PASS it should not get: hidden mint, owner, pause, fee or upgrade path the rules miss |
| API, MCP, webhooks | Auth or session bypass, SSRF through source import, webhook signature forgery, data from another user's watches |

Spam, rate-limit tuning and findings that need a compromised maintainer machine are out of scope.

## What happens next

1. We confirm the report and its severity.
2. We fix it on a private branch. Contract fixes ship as an upgrade that waits out the public timelock delay (24 hours on mainnet), so the fix is visible onchain before it takes effect.
3. We publish the advisory with credit to you, unless you'd rather stay anonymous.
