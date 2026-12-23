# Contributing

ANTPROOF gets better every time someone finds a contract it reads wrong. The most valuable contributions are, in order:

1. **A contract the engine misjudges**: open a [verdict report](https://github.com/antproof/antproof/issues/new?template=verdict.yml) with the chain ID, address and check link.
2. **A new rule**: open a [rule proposal](https://github.com/antproof/antproof/issues/new?template=rule.yml) before writing code, so the question and its limitation are agreed first.
3. **Fixes and tests** for anything in the issue tracker.

Security bugs go through [SECURITY.md](SECURITY.md), never a public issue.

## Setup

Follow [Run it locally](README.md#run-it-locally). `./scripts/local-stack.sh` forks Robinhood Chain Testnet, deploys the three contracts and starts the worker, so you test against real chain state.

## Before you open a PR

```bash
pnpm build
pnpm test                          # contracts, engine, SDK, worker, web
pnpm --filter @antproof/web e2e    # browser tests, against the local stack
```

- Branch from `main` and open the PR against `main`. `testnet` and `mainnet` are release branches; maintainers promote to them.
- One change per PR. Commit messages follow `type: summary` (`feat`, `fix`, `test`, `ci`, `docs`, `refactor`), in the imperative.
- TypeScript stays strict. Browser code imports from `@antproof/engine/client` and `@antproof/engine/skills` only.
- New behavior comes with a test. A new rule needs at least one contract that passes it and one that fails it.

## Rules and skills

A rule answers one question about a contract with PASS, FAIL or UNKNOWN, plus the evidence behind it. A skill is a versioned bundle of rules.

- Rules live in `packages/engine/src/rules.ts`, skills in `packages/engine/src/skills.ts`.
- Every rule carries its question and its written limitation. If the engine can't prove an answer, the verdict is `UNKNOWN` with the reason.
- Rules read code and chain state only. Price, liquidity and holder counts never move a verdict.
- Changing a rule changes the skill's content hash, so it ships as a new skill version registered in `AntProofRegistry`. Old proofs stay bound to the version that produced them.

## Contracts

`contracts/` is a Hardhat project. `AntProofRegistry` and `AntProofRecorder` are UUPS proxies owned by `AntProofTimelock`. Keep storage layout append-only. `pnpm --filter @antproof/contracts test` runs the OpenZeppelin storage-layout check and walks a full upgrade through the timelock.

## License

By contributing you agree that your work is licensed under [Apache-2.0](LICENSE).
