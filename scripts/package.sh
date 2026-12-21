#!/usr/bin/env bash
# Collects the built web app, worker and migrations into release/, ready to copy to a server.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf release && mkdir -p release/worker release/db
cp -R apps/web/.next/standalone release/web
cp -R apps/web/.next/static release/web/apps/web/.next/static
cp -R apps/web/public release/web/apps/web/public
cp apps/worker/dist/*.mjs release/worker/
cp -R packages/db/prisma release/db/prisma
cp packages/db/prisma.config.ts release/db/
cp -R packages/protocol/deployments release/deployments
rm -f release/deployments/local.json
# Standalone tracing can pick up local environment files.
find release -name '.env*' -delete
git rev-parse --short HEAD > release/VERSION
