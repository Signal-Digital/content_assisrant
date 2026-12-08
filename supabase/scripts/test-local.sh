#!/usr/bin/env bash
# Applique les migrations sur un Postgres vierge puis exécute les tests SQL.
# - Avec DATABASE_URL : utilise cette base (ex. service Postgres en CI).
# - Sans : crée une base temporaire locale (binaire Postgres 16 requis).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PSQL_OPTS=(-v ON_ERROR_STOP=1 -q -X)

run_all() {
  local url="$1"
  psql "$url" "${PSQL_OPTS[@]}" -f "$ROOT/scripts/local-stubs.sql"
  for f in "$ROOT"/migrations/*.sql; do
    echo "→ migration $(basename "$f")"
    psql "$url" "${PSQL_OPTS[@]}" -f "$f"
  done
  for f in "$ROOT"/tests/*.test.sql; do
    echo "→ test $(basename "$f")"
    psql "$url" "${PSQL_OPTS[@]}" -f "$f" 2>&1 | sed -n 's/^.*NOTICE:  //p; s/^.*ERROR:  /❌ /p; /passés/p'
  done
}

if [[ -n "${DATABASE_URL:-}" ]]; then
  run_all "$DATABASE_URL"
  exit 0
fi

PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
TMP="$(mktemp -d)"
RUN_AS=()
if [[ "$(id -u)" == "0" ]]; then
  chown -R postgres "$TMP" 2>/dev/null || { echo "Utilisateur postgres introuvable"; exit 1; }
  RUN_AS=(runuser -u postgres --)
fi
cleanup() { "${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

"${RUN_AS[@]}" "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
"${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$TMP/data" -o "-k $TMP -p 54329 -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null
"${RUN_AS[@]}" "$PGBIN/createdb" -h "$TMP" -p 54329 -U postgres test

run_all "postgresql://postgres@/test?host=$TMP&port=54329"
