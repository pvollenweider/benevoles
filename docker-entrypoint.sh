#!/bin/sh

# SPDX-FileCopyrightText: 2026 Philippe Vollenweider
# SPDX-License-Identifier: AGPL-3.0-only

set -e

# docker-compose.yml gives the app the database's own variables, not a URL: the URL is built here,
# each part encoded, so any password works and the two never disagree. An explicit DATABASE_URL
# (Kubernetes, another host) is used as is.
if [ -z "${DATABASE_URL:-}" ]; then
  if [ -z "${POSTGRES_PASSWORD:-}" ]; then
    echo "✗ DATABASE_URL ou POSTGRES_PASSWORD requis (voir docs/deploiement.md)" >&2
    exit 1
  fi
  DATABASE_URL="$(node scripts/database-url.mjs)"
  export DATABASE_URL
fi

# Maintenance mode (#1533): a pod restarted while the platform is frozen must come back and
# serve the maintenance page even with the database stopped (a restore), so it does not wait
# for it. Only where migrations are not this container's job (Kubernetes): elsewhere the wait
# and the migrations below stay, whatever the flag. Path shared with src/lib/maintenance.ts.
MAINTENANCE_FLAG="${MAINTENANCE_FILE:-/etc/benevoles/maintenance/maintenance}"
if [ -f "$MAINTENANCE_FLAG" ] && [ "${MIGRATE_ON_START:-true}" = "false" ]; then
  echo "↷ Maintenance en cours : démarrage sans attendre PostgreSQL"
else
echo "⏳ Attente de PostgreSQL…"
until node -e "
  const net = require('net');
  const url = new URL(process.env.DATABASE_URL);
  const s = net.connect({ host: url.hostname, port: url.port || 5432 }, () => process.exit(0));
  s.on('error', () => process.exit(1));
" 2>/dev/null; do
  sleep 1
done
echo "✓ PostgreSQL prêt"
fi

# Migrations: on by default (docker-compose / self-hosting). In Kubernetes they run once per
# deploy in a dedicated Job (k8s/job-migrate.yaml, #314) and the app pods set
# MIGRATE_ON_START=false, so pods starting during a rollout never migrate concurrently.
if [ "${MIGRATE_ON_START:-true}" != "false" ]; then
  echo "⏳ Migrations Prisma…"
  ./node_modules/.bin/prisma migrate deploy
  echo "✓ Migrations appliquées"
else
  echo "↷ Migrations ignorées (MIGRATE_ON_START=false, appliquées par le Job de migration)"
fi

# Warm-up before readiness: the server starts below, and scripts/warmup.mjs requests its public
# pages in the background (from the sitemap, on localhost) so the first visitors after a deploy
# don't pay for the cold start. Whatever the outcome (done, failed, time cap, WARMUP=false), the
# readiness file is written afterwards, and /api/health/ready (the Kubernetes readiness probe)
# answers 200 from then on. Only for the server itself: the migration Job runs `true` instead.
# Default path shared with src/lib/readiness.ts (DEFAULT_READY_FILE).
READY_FILE="${WARMUP_READY_FILE:-/tmp/benevoles-ready}"
rm -f "$READY_FILE"
if [ "$*" = "node server.js" ]; then
  if [ "${WARMUP:-true}" != "false" ]; then
    ( node scripts/warmup.mjs || echo "[warmup] exited with an error, continuing"; touch "$READY_FILE" ) &
  else
    touch "$READY_FILE"
  fi
fi

exec "$@"
