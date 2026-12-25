#!/bin/sh

# SPDX-FileCopyrightText: 2026 Philippe Vollenweider
# SPDX-License-Identifier: AGPL-3.0-only

# Entry point of the « postgres » service of docker-compose.yml since version 3.0.0 (PostgreSQL 19).
# An update made without the migration would create a new, empty database next to the old one, and
# the site would open without any data. This stops it and says where the procedure is. A new
# installation (no old data) and a migrated one (new data present) start as usual.

set -eu

OLD="${OLD_PGDATA:-/ancien-postgresql-16}"
NEW="${PGDATA:-/var/lib/postgresql/19/docker}"

if [ -f "$OLD/PG_VERSION" ] && [ ! -f "$NEW/PG_VERSION" ] && [ "${MIGRATION_POSTGRESQL_19:-}" != "1" ]; then
  cat >&2 <<'MESSAGE'
✗ PostgreSQL 19 ne démarre pas : vos données sont encore dans le volume de PostgreSQL 16.
  Elles sont intactes. Suivez docs/migrer-vers-postgresql-19.md pour les reprendre :
  https://github.com/pvollenweider/benevoles/blob/main/docs/migrer-vers-postgresql-19.md
MESSAGE
  exit 1
fi

exec "${POSTGRES_ENTRYPOINT:-docker-entrypoint.sh}" "$@"
