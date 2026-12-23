#!/usr/bin/env bash
# Usage: scripts/deploy.sh <testnet|mainnet> <ssh destination> <antproof.tar.gz from CI>
# Uploads a CI build, migrates the database, switches the release and rolls back if health fails.
set -euo pipefail
# SSH_OPTS, e.g. "-i ~/.ssh/key -o IdentitiesOnly=yes", is passed to ssh and scp.
opts=${SSH_OPTS:-}
net=$1 host=$2 archive=$3
[[ "$net" == testnet || "$net" == mainnet ]] || { echo "Unknown network"; exit 1; }
release=$(tar -xzOf "$archive" ./VERSION)-$(date -u +%Y%m%d%H%M%S)
scp -q $opts "$archive" "$host:/tmp/antproof-$release.tar.gz"
ssh $opts "$host" bash -s -- "$net" "$release" <<'REMOTE'
set -euo pipefail
net=$1 root=/opt/antproof/$1 release=/opt/antproof/$1/releases/$2 archive=/tmp/antproof-$2.tar.gz
previous=$(readlink -f "$root/current" 2>/dev/null || true)
install -d -o antproof -g antproof "$release"
tar -xzf "$archive" -C "$release" && chown -R antproof:antproof "$release" && rm -f "$archive"
grep -q "\"chainId\": $( [ "$net" = testnet ] && echo 46630 || echo 4663 )" "$release/deployments/$( [ "$net" = testnet ] && echo 46630 || echo 4663 ).json"
runuser -u antproof -- bash -c "set -a; . $root/database.env; set +a; cd $release/db && HOME=/opt/antproof npm install --silent --no-save --no-audit --no-fund prisma@7.10.1 >/dev/null && npx prisma migrate deploy | tail -1"
ln -sfn "$release" "$root/current"
systemctl restart "antproof-web@$net" "antproof-worker@$net"
port=$(grep -E '^PORT=' "$root/web.env" | cut -d= -f2)
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:$port/api/health" >/dev/null 2>&1; then
    # Health reads a recent worker heartbeat, so also make sure the new worker is not crash-looping.
    pid=$(systemctl show -p MainPID --value "antproof-worker@$net"); sleep 20
    if [ "$pid" = 0 ] || [ "$pid" != "$(systemctl show -p MainPID --value "antproof-worker@$net")" ]; then echo "worker restarted"; break; fi
    echo "healthy: $release"
    ls -1dt "$root"/releases/* | tail -n +4 | xargs -r rm -rf --
    exit 0
  fi
  sleep 2
done
echo "health check failed"
if [ -n "$previous" ]; then ln -sfn "$previous" "$root/current"; systemctl restart "antproof-web@$net" "antproof-worker@$net"; echo "rolled back to $previous"; fi
exit 1
REMOTE
