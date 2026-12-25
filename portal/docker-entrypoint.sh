#!/bin/sh
set -e

# The demo runs PostgreSQL inside this container when no external database is
# configured. It is a throwaway database for fake data: every deploy starts
# from an empty /data and re-runs the seed. Production only runs `node server.js`
# on its own PostgreSQL and never goes through this block (DEMO_MODE is off).
if [ "$DEMO_MODE" = "1" ] || [ "$DEMO_MODE" = "true" ]; then
  if [ -z "$DATABASE_URL" ] && [ -z "$PGHOST" ]; then
    PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -n 1)"
    if [ -n "$PG_BIN" ]; then
      export PATH="$PG_BIN:$PATH"
    fi
    PGDATA_DIR="${PGDATA:-/data/pgdata}"
    SOCK_DIR="/tmp/darsjo-pgsock"
    mkdir -p "$PGDATA_DIR" "$SOCK_DIR"
    if [ ! -s "$PGDATA_DIR/PG_VERSION" ]; then
      initdb -D "$PGDATA_DIR" -U darsjo --auth=trust --encoding=UTF8 --locale=C >/dev/null
      printf "\nlisten_addresses = '127.0.0.1'\n" >> "$PGDATA_DIR/postgresql.conf"
    fi
    if ! pg_ctl -D "$PGDATA_DIR" -l /tmp/darsjo-pg.log \
      -o "-p 5432 -k $SOCK_DIR -c shared_buffers=32MB -c max_connections=20" -w start >/dev/null; then
      cat /tmp/darsjo-pg.log >&2 || true
      exit 1
    fi
    export DATABASE_URL="postgres://darsjo@127.0.0.1:5432/postgres"
  fi
  node seed_demo.js || exit 1
fi

exec node server.js
