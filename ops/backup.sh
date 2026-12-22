#!/usr/bin/env bash
# Nightly pg_dump per network, 14 days kept. Restore: docker exec -i antproof-db pg_restore -U postgres -d <db> --clean < file
set -euo pipefail
net="$1"; dir=/opt/antproof/$net/backups
docker exec antproof-db pg_dump -U postgres -Fc "antproof_$net" > "$dir/antproof_$net-$(date +%F).dump"
find "$dir" -name '*.dump' -mtime +14 -delete
echo "$(date -Is) backup $net ok $(du -h "$dir/antproof_$net-$(date +%F).dump" | cut -f1)"
