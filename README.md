# ANTPROOF

Check the rules. Record the proof.

ANTPROOF answers questions about a deployed contract on Robinhood Chain: who can mint, pause, upgrade or empty it. Every answer carries evidence, and the digest of the result can be recorded onchain.

## Layout

| Path | What it holds |
| --- | --- |
| `contracts` | AntProofRegistry, AntProofRecorder and AntProofTimelock |
| `packages/engine` | Bytecode, source matching, call tracing, rules and skills |
| `packages/protocol` | ABIs, EIP-712 types and deployment files |
| `packages/db` | Prisma schema and migrations |
| `packages/sdk` | Client for the public API |
| `apps/worker` | Check queue, event indexer, watches and webhooks |
| `apps/web` | Website, public API and MCP server |
| `ops` | systemd units and proxy configuration |

## Run it locally

Needs Node 22 or later, pnpm, Docker and Foundry.

```bash
pnpm install
docker run -d --name antproof-pg -p 127.0.0.1:55440:5432 -e POSTGRES_USER=antproof -e POSTGRES_PASSWORD=antproof -e POSTGRES_DB=antproof postgres:17-alpine
cp .env.example .env            # fill in the values
./scripts/local-stack.sh        # forks testnet, deploys the contracts, runs the worker
pnpm --filter @antproof/web dev
```

## Test

```bash
pnpm test
pnpm --filter @antproof/web e2e   # needs the local stack
```

## Release

A push to `testnet` or `mainnet` builds one archive in GitHub Actions. `scripts/deploy.sh` uploads it, runs migrations and switches the release.
