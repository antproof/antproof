#!/usr/bin/env bash
# Usage: scripts/deploy.sh <testnet|mainnet> <ssh host> <antproof.tar.gz>
# Uploads a build made by CI, migrates the database, switches the release and rolls back if health fails.
set -euo pipefail
env_name=$1 host=$2 archive=$3
[[ "$env_name" == testnet || "$env_name" == mainnet ]] || { echo "Unknown environment"; exit 1; }
stamp=$(date -u +%Y%m%d-%H%M%S)
scp -q "$archive" "$host:/tmp/antproof-$stamp.tar.gz"
ssh "$host" bash -s -- "$env_name" "$stamp" <<'REMOTE'
set -euo pipefail
root=/srv/antproof/$1 release=/srv/antproof/$1/releases/$2 archive=/tmp/antproof-$2.tar.gz
previous=$(readlink -f "$root/current" 2>/dev/null || true)
sudo -u antproof mkdir -p "$release"
sudo -u antproof tar -xzf - -C "$release" < "$archive" && rm -f "$archive"
sudo -u antproof bash -c "set -a; . $root/.env; set +a; cd $release/db && npm install --silent --no-save --no-audit --no-fund prisma@7.10.1 && npx prisma migrate deploy"
sudo -u antproof ln -sfn "$release" "$root/current"
sudo systemctl restart "antproof-web@$1" "antproof-worker@$1"
port=$(sudo grep -E '^PORT=' "$root/.env" | cut -d= -f2)
for _ in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:$port/api/health" >/dev/null 2>&1; then echo "healthy: $release"; ls -1dt "$root"/releases/* | tail -n +4 | xargs -r sudo rm -rf --; exit 0; fi
  sleep 1
done
echo "health check failed"
if [ -n "$previous" ]; then sudo -u antproof ln -sfn "$previous" "$root/current"; sudo systemctl restart "antproof-web@$1" "antproof-worker@$1"; echo "rolled back to $previous"; fi
exit 1
REMOTE
