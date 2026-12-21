#!/usr/bin/env bash
# Collects the built web app, worker and migrations into release/, ready to copy to a server.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf release && mkdir -p release/worker release/db release/deployments
cp -R apps/web/.next/standalone release/web
cp -R apps/web/.next/static release/web/apps/web/.next/static
cp -R apps/web/public release/web/apps/web/public
cp apps/worker/dist/*.mjs release/worker/
cp -R packages/db/prisma release/db/prisma
cp packages/db/prisma.config.ts release/db/
# Tracked files only: the first build happens before any network has a deployment.
git ls-files packages/protocol/deployments | xargs -I{} cp {} release/deployments/
# Standalone tracing can pick up local environment files.
find release -name '.env*' -delete
git rev-parse --short HEAD > release/VERSION
