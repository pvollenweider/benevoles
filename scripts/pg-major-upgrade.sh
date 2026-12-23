#!/usr/bin/env bash

# SPDX-FileCopyrightText: 2026 Philippe Vollenweider
# SPDX-License-Identifier: AGPL-3.0-only

# Copies the database from one PostgreSQL server to an EMPTY server of a later major version, then
# compares both (docs/plan-migration-postgres-19.md, steps 4.4 to 4.6). It never changes the source
# database, and never switches the application: the Service selector is a separate, manual step.
#
#   1. checks: versions, empty target, no role membership it would not copy
#   2. snapshot of the source (row counts and checksums, structure, owners, rights)
#   3. pg_dump on the source, copied out, checksummed (and kept encrypted if KEEP_DIR is set)
#   4. roles (with their password hashes, piped from server to server, never displayed), rights and
#      settings of the database, pg_restore in a single transaction, ANALYZE
#   5. the source again, to detect a write made meanwhile, then the target: any difference fails
#
# Usage (prints what it would do; APPLY=1 does it):
#   FROM=docker:<container> TO=docker:<container> scripts/pg-major-upgrade.sh
#   KUBE_CONTEXT=default KEEP_DIR=<folder> \
#     FROM=kube:pod/<16> TO=kube:pod/<19> scripts/pg-major-upgrade.sh
#
# In the cluster, name the pods (kubectl get pods -l app=postgres -L pg-major), never a Deployment:
# both servers carry « app: postgres », which is the whole selector of the Deployment « postgres »,
# so `kubectl exec deploy/postgres` can land on either of them.
#
# KEEP_DIR (mandatory with kube:) receives the dump encrypted like a nightly backup. The passphrase
# comes from BACKUP_PASSPHRASE, or is asked on the terminal; it is never an argument.
# Freeze the writes first (make maintenance ON=1): the script refuses a source that changes.

set -euo pipefail
umask 077

DB="${DB:-benevoles}"
NAMESPACE="${NAMESPACE:-benevoles}"
ROLE_LIST="'benevoles_owner', 'benevoles_app'"
ROLE_PATTERN="benevoles_owner|benevoles_app"
REMOTE_DUMP="/tmp/pg-major-upgrade.dump"
DONE="pg-major-upgrade: done"
FROM="${FROM:-}"
TO="${TO:-}"
APPLY="${APPLY:-0}"
KEEP_DIR="${KEEP_DIR:-}"
WORK=""
STARTED=0

fail() {
  echo "ERREUR : $*" >&2
  exit 1
}

step() {
  echo "==> [$((SECONDS - STARTED)) s] $*"
}

for server in "$FROM" "$TO"; do
  case "$server" in
    docker:?*) ;;
    kube:pod/?*)
      [ -n "${KUBE_CONTEXT:-}" ] || fail "KUBE_CONTEXT est obligatoire avec kube:."
      [ -n "$KEEP_DIR" ] || fail "KEEP_DIR est obligatoire avec kube: (copie chiffrée du dump)."
      ;;
    *) fail "FROM et TO doivent valoir docker:<conteneur> ou kube:pod/<nom> (reçu : « ${server} »)." ;;
  esac
done
[ "$FROM" != "$TO" ] || fail "FROM et TO désignent le même serveur."
[ -z "$KEEP_DIR" ] || [ -d "$KEEP_DIR" ] || fail "KEEP_DIR n'existe pas : ${KEEP_DIR}"

if [ "$APPLY" != "1" ]; then
  cat <<EOF
Simulation : rien n'est lu ni écrit. Avec APPLY=1, le script :
  1. vérifie que ${TO} est vide et d'une version majeure plus récente que ${FROM} ;
  2. relève les nombres de lignes, sommes de contrôle, structure et droits de ${FROM} ;
  3. prend un dump de « ${DB} » sur ${FROM}${KEEP_DIR:+, et en garde une copie chiffrée dans ${KEEP_DIR}} ;
  4. crée benevoles_owner et benevoles_app sur ${TO}, y restaure le dump, puis ANALYZE ;
  5. compare les deux serveurs et s'arrête au moindre écart.
Il ne modifie pas ${FROM} et ne bascule pas l'application.
EOF
  exit 0
fi

# Runs a command in a server's container; standard input goes through.
in_server() {
  local server=$1
  shift
  case "$server" in
    docker:*) docker exec -i "${server#docker:}" "$@" ;;
    kube:*) kubectl --context "$KUBE_CONTEXT" -n "$NAMESPACE" exec -i "${server#kube:}" -c postgres -- "$@" ;;
  esac
}

# Runs shell code in a server's container ($2, then its arguments) and proves that it ran to its
# end: the code is followed by a marker, checked and removed here. Seen with kubectl 1.27 against
# Kubernetes 1.34: a remote command that prints nothing gets an EMPTY standard input, and kubectl
# still exits 0. A command that ends with an output does not have this problem.
remote() {
  local server=$1 code=$2
  shift 2
  in_server "$server" sh -c "set -e; ${code}
echo '${DONE}'" sh "$@" | awk -v mark="$DONE" 'NR > 1 { print last } { last = $0 } END { exit last != mark }'
}

# SQL on standard input, as the server's own superuser (POSTGRES_USER of its container).
sql() {
  # shellcheck disable=SC2016
  remote "$1" 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' "$DB"
}

cleanup() {
  status=$?
  trap - EXIT INT TERM
  stty echo 2>/dev/null || true
  # The dump holds personal data: it stays neither in the containers nor on this machine.
  for server in "$FROM" "$TO"; do
    in_server "$server" rm -f "$REMOTE_DUMP" </dev/null >/dev/null 2>&1 \
      || echo "ATTENTION : supprimer ${REMOTE_DUMP} à la main sur ${server}." >&2
  done
  [ -z "$WORK" ] || rm -rf "$WORK"
  if [ "$status" -ne 0 ]; then
    echo "Arrêt : ${FROM} n'a pas été modifié. Vider ${TO} avant de recommencer." >&2
  fi
  exit "$status"
}

# One line per fact, comparable between two major versions. No row content is printed: only counts
# and a sum of digests. MAINTAIN (17) and the NOT NULL constraints of the catalog (18) are left out,
# they only exist on the newer side; NOT NULL itself is compared with the columns.
snapshot() {
  sql "$1" <<'SQL'
SET timezone = 'UTC';
SET search_path = pg_catalog;
SELECT format('SELECT %L, count(*), coalesce(sum((''x'' || substr(md5(t::text), 1, 15))::bit(60)::bigint::numeric), 0) FROM %I.%I t',
  'rows ' || c.relname, n.nspname, c.relname)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') ORDER BY c.relname COLLATE "C" \gexec
SELECT format('SELECT %L, last_value, is_called FROM %I.%I', 'sequence ' || c.relname, n.nspname, c.relname)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'S' ORDER BY c.relname COLLATE "C" \gexec
SELECT line FROM (
  SELECT 'schema ' || nspname AS line FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname <> 'information_schema'
  UNION ALL SELECT 'extension ' || extname FROM pg_extension
  UNION ALL SELECT format('column %s.%s %s notnull=%s default=%s', c.relname, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull, pg_get_expr(d.adbin, d.adrelid))
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm') AND a.attnum > 0 AND NOT a.attisdropped
  UNION ALL SELECT format('index %s valid=%s', pg_get_indexdef(i.indexrelid), i.indisvalid)
    FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid WHERE c.relnamespace = 'public'::regnamespace
  UNION ALL SELECT format('constraint %s %s %s', conrelid::regclass, conname, pg_get_constraintdef(oid))
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype <> 'n'
  UNION ALL SELECT 'trigger ' || pg_get_triggerdef(t.oid)
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE c.relnamespace = 'public'::regnamespace AND NOT t.tgisinternal
  UNION ALL SELECT format('policy %s %s %s', tablename, policyname, coalesce(qual, '')) FROM pg_policies WHERE schemaname = 'public'
  UNION ALL SELECT format('enum %s %s', enumtypid::regtype, string_agg(enumlabel, ',' ORDER BY enumsortorder)) FROM pg_enum GROUP BY enumtypid
  UNION ALL SELECT format('function %s owner=%s body=%s', p.oid::regprocedure, p.proowner::regrole, md5(p.prosrc))
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND NOT EXISTS (SELECT 1 FROM pg_depend x WHERE x.classid = 'pg_proc'::regclass AND x.objid = p.oid AND x.deptype = 'e')
  UNION ALL SELECT format('relation %s kind=%s owner=%s', relname, relkind, relowner::regrole)
    FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p', 'v', 'm', 'S')
  UNION ALL SELECT format('type %s owner=%s', typname, typowner::regrole)
    FROM pg_type WHERE typnamespace = 'public'::regnamespace AND typtype IN ('e', 'd')
  UNION ALL SELECT format('grant on %s: %s to %s grantable=%s', c.relname, a.privilege_type, CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END, a.is_grantable)
    FROM pg_class c, aclexplode(coalesce(c.relacl, acldefault(CASE c.relkind WHEN 'S' THEN 's'::"char" ELSE 'r'::"char" END, c.relowner))) a
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p', 'v', 'm', 'S') AND a.privilege_type <> 'MAINTAIN'
  UNION ALL SELECT format('grant on function %s: %s to %s', p.oid::regprocedure, a.privilege_type, CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END)
    FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a WHERE p.pronamespace = 'public'::regnamespace
  UNION ALL SELECT format('grant on schema %s: %s to %s', n.nspname, a.privilege_type, CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END)
    FROM pg_namespace n, aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a WHERE n.nspname = 'public'
  UNION ALL SELECT format('schema public owner=%s', nspowner::regrole) FROM pg_namespace WHERE nspname = 'public'
  UNION ALL SELECT format('grant on database: %s to %s grantable=%s', a.privilege_type, CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END, a.is_grantable)
    FROM pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a WHERE d.datname = current_database()
  UNION ALL SELECT format('database owner=%s encoding=%s collate=%s ctype=%s', datdba::regrole, pg_encoding_to_char(encoding), datcollate, datctype)
    FROM pg_database WHERE datname = current_database()
  UNION ALL SELECT format('default rights of %s on %s: %s to %s', d.defaclrole::regrole, d.defaclobjtype, a.privilege_type, CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END)
    FROM pg_default_acl d, aclexplode(d.defaclacl) a WHERE a.privilege_type <> 'MAINTAIN'
  UNION ALL SELECT format('setting role=%s database=%s %s', CASE setrole WHEN 0 THEN '*' ELSE setrole::regrole::text END, setdatabase <> 0, array_to_string(setconfig, ' | '))
    FROM pg_db_role_setting WHERE setdatabase IN (0, (SELECT oid FROM pg_database WHERE datname = current_database()))
  UNION ALL SELECT format('role %s super=%s inherit=%s createrole=%s createdb=%s login=%s replication=%s bypassrls=%s limit=%s password=%s until=%s',
      rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin, rolreplication, rolbypassrls, rolconnlimit, rolpassword IS NOT NULL, rolvaliduntil)
    FROM pg_authid WHERE rolname !~ '^pg_'
) facts ORDER BY line COLLATE "C";
SQL
}

digest_in() {
  in_server "$1" sha256sum "$REMOTE_DUMP" </dev/null | cut -d' ' -f1
}

digest_here() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum; else shasum -a 256; fi | cut -d' ' -f1
}

gpg_backup() {
  printf '%s\n' "$BACKUP_PASSPHRASE" | gpg --homedir "$WORK/gnupg" --quiet --batch --yes --no-tty \
    --pinentry-mode loopback --passphrase-fd 0 --no-symkey-cache "$@"
}

STARTED=$SECONDS

# ---- 1. checks ---------------------------------------------------------------------------
FROM_VERSION=$(sql "$FROM" <<<"SHOW server_version_num") || fail "pas de réponse complète de $FROM."
TO_VERSION=$(sql "$TO" <<<"SHOW server_version_num") || fail "pas de réponse complète de $TO."
[ $((TO_VERSION / 10000)) -gt $((FROM_VERSION / 10000)) ] \
  || fail "la cible (${TO_VERSION}) doit être d'une version majeure plus récente que la source (${FROM_VERSION})."
[ "$(sql "$TO" <<<"SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace")" = "0" ] \
  || fail "la base « ${DB} » de ${TO} n'est pas vide."
[ "$(sql "$FROM" <<<"SELECT count(*) FROM pg_roles WHERE rolname IN (${ROLE_LIST})")" = "2" ] \
  || fail "la source n'a pas les deux rôles attendus (benevoles_owner, benevoles_app)."
[ "$(sql "$TO" <<<"SELECT count(*) FROM pg_roles WHERE rolname IN (${ROLE_LIST})")" = "0" ] \
  || fail "les rôles existent déjà sur ${TO} : repartir d'un serveur vide."
[ "$(sql "$FROM" <<<"SELECT count(*) FROM pg_auth_members WHERE member::regrole::text IN (${ROLE_LIST}) OR roleid::regrole::text IN (${ROLE_LIST})")" = "0" ] \
  || fail "un des rôles est membre d'un autre rôle : ce script ne copie pas les appartenances."

WORK=$(mktemp -d)
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

if [ -n "$KEEP_DIR" ]; then
  command -v gpg >/dev/null 2>&1 || fail "gpg est introuvable."
  mkdir -m 700 "$WORK/gnupg"
  if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
    [ -t 0 ] || fail "BACKUP_PASSPHRASE n'est pas définie et l'entrée standard n'est pas un terminal."
    printf 'Phrase secrète des sauvegardes : ' >&2
    stty -echo
    IFS= read -r BACKUP_PASSPHRASE
    stty echo
    printf '\n' >&2
  fi
  [ -n "$BACKUP_PASSPHRASE" ] || fail "la phrase secrète est vide."
fi
step "PostgreSQL ${FROM_VERSION} -> ${TO_VERSION}, base de $(sql "$FROM" <<<"SELECT pg_size_pretty(pg_database_size(current_database()))")"

# ---- 2. source snapshot ------------------------------------------------------------------
step "Relevé de la source"
snapshot "$FROM" > "$WORK/before.txt"

# ---- 3. dump -----------------------------------------------------------------------------
step "Dump sur la source"
# shellcheck disable=SC2016
remote "$FROM" 'umask 077; pg_dump -Fc -U "$POSTGRES_USER" -d "$1" -f "$2"' "$DB" "$REMOTE_DUMP" </dev/null
in_server "$FROM" cat "$REMOTE_DUMP" </dev/null > "$WORK/db.dump"
DIGEST=$(digest_in "$FROM")
[ "$(digest_here < "$WORK/db.dump")" = "$DIGEST" ] || fail "la copie du dump est incomplète."
step "Dump copié et contrôlé ($(wc -c < "$WORK/db.dump" | tr -d ' ') octets)"
if [ -n "$KEEP_DIR" ]; then
  KEPT="$KEEP_DIR/${DB}_$(date -u +%Y-%m-%d_%H-%M)_avant-migration.dump.gpg"
  gpg_backup --symmetric --cipher-algo AES256 --s2k-digest-algo SHA512 --s2k-count 65011712 \
    --compress-algo none --output "$KEPT" "$WORK/db.dump"
  gpg_backup --decrypt --output "$WORK/verify.dump" "$KEPT"
  [ "$(digest_here < "$WORK/verify.dump")" = "$DIGEST" ] || fail "la copie chiffrée ne redonne pas le dump."
  rm -f "$WORK/verify.dump"
  step "Copie chiffrée et vérifiée : ${KEPT}"
fi
unset BACKUP_PASSPHRASE

# ---- 4. roles, rights, restore -----------------------------------------------------------
step "Rôles, droits et réglages de la base"
# The two roles only: the superuser already exists. Output and errors are dropped on purpose, an
# error message would quote the statement and its password hash.
# shellcheck disable=SC2016
{
  echo "SET log_min_error_statement = panic;"
  remote "$FROM" 'pg_dumpall --globals-only -U "$POSTGRES_USER"' </dev/null 2>/dev/null \
    | grep -E "^(CREATE|ALTER) ROLE (${ROLE_PATTERN})[ ;]"
} | sql "$TO" >/dev/null 2>&1 || fail "la création des rôles a échoué (détail masqué, il contiendrait une empreinte de mot de passe)."
sql "$FROM" > "$WORK/database.sql" <<'SQL'
SELECT format('REVOKE ALL ON DATABASE %I FROM PUBLIC;', datname) FROM pg_database WHERE datname = current_database() AND datacl IS NOT NULL;
SELECT format('GRANT %s ON DATABASE %I TO %s%s;', a.privilege_type, d.datname,
  CASE a.grantee WHEN 0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END, CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END)
FROM pg_database d, aclexplode(d.datacl) a WHERE d.datname = current_database();
SELECT format('ALTER %s SET %I TO %L;',
  CASE s.setrole WHEN 0 THEN format('DATABASE %I', current_database()) ELSE format('ROLE %s IN DATABASE %I', s.setrole::regrole, current_database()) END,
  split_part(c, '=', 1), substr(c, strpos(c, '=') + 1))
FROM pg_db_role_setting s JOIN pg_database d ON d.oid = s.setdatabase, unnest(s.setconfig) c WHERE d.datname = current_database();
SQL
sql "$TO" < "$WORK/database.sql"

step "Restauration"
# shellcheck disable=SC2016
remote "$TO" 'umask 077; cat > "$1"' "$REMOTE_DUMP" < "$WORK/db.dump"
[ "$(digest_in "$TO")" = "$DIGEST" ] || fail "la copie du dump vers la cible est incomplète."
# shellcheck disable=SC2016
remote "$TO" 'pg_restore --exit-on-error --single-transaction -U "$POSTGRES_USER" -d "$1" "$2"' "$DB" "$REMOTE_DUMP" </dev/null
sql "$TO" <<<"ANALYZE"

# ---- 5. comparison -----------------------------------------------------------------------
step "Contrôle"
snapshot "$FROM" > "$WORK/after.txt"
snapshot "$TO" > "$WORK/target.txt"
if ! diff "$WORK/before.txt" "$WORK/after.txt"; then
  fail "la source a changé pendant l'opération : geler les écritures, puis recommencer."
fi
if ! diff "$WORK/after.txt" "$WORK/target.txt"; then
  fail "la cible diffère de la source (« < » source, « > » cible) : ne pas basculer."
fi
TABLES=$(grep -c '^rows ' "$WORK/target.txt")
[ "$TABLES" -gt 0 ] || fail "aucune table à comparer."
step "OK : ${TABLES} tables identiques (lignes et contenu), structure, propriétaires et droits égaux."
echo "    L'application n'a pas été basculée. Étape suivante : le sélecteur du Service (plan, 4.7)."
