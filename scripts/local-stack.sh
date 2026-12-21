#!/usr/bin/env bash
# Starts a fresh testnet fork, deploys the contracts to it, empties the local database and runs the worker.
# The testnet node keeps recent state only, so an old fork stops working. Restart this script when that happens.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a

case "$DATABASE_URL" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "DATABASE_URL must point at this machine"; exit 1;; esac

trap 'kill $(jobs -p) 2>/dev/null' EXIT
# The seed avoids anvil's default accounts, which carry code on public networks. Cancun rules skip the block hash contract.
anvil --fork-url "${FORK_URL:-https://rpc.testnet.chain.robinhood.com}" --chain-id 46630 --hardfork cancun --mnemonic-seed-unsafe 4663 --port 8547 --host 127.0.0.1 --silent &
until cast chain-id --rpc-url http://127.0.0.1:8547 >/dev/null 2>&1; do sleep 0.3; done

ATTESTER_ADDRESS=$(cast wallet address --private-key "$ATTESTER_PRIVATE_KEY")
export ATTESTER_ADDRESS
(cd contracts && npx hardhat run scripts/deploy.ts --network localFork)
cast rpc anvil_mine 0x5 --rpc-url http://127.0.0.1:8547 >/dev/null

(cd packages/db && npx prisma migrate deploy >/dev/null)
psql_container=${PG_CONTAINER:-antproof-pg}
docker exec "$psql_container" psql -q -U antproof -d antproof -c "DO \$\$ DECLARE t text; BEGIN SELECT string_agg(format('%I', tablename), ',') INTO t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'; EXECUTE 'TRUNCATE ' || t || ' CASCADE'; END \$\$;"

(cd apps/worker && pnpm -s build)
echo "stack ready"
cd apps/worker && node dist/main.mjs
