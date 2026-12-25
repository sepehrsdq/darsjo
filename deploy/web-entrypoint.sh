#!/bin/sh
set -e

# Production / plain docker run: just serve Next.js exactly like before.
if [ "$DEMO_MODE" != "1" ] && [ "$DEMO_MODE" != "true" ]; then
  cd /app/web
  exec node server.js
fi

# Demo mode: run the real file portal (with its own throwaway PostgreSQL)
# inside the same container as the web app, behind deploy/web-demo-proxy.js.
# No extra Railway service or Database is needed.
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
    -o "-p 5432 -k $SOCK_DIR -c shared_buffers=16MB -c max_connections=12" -w start >/dev/null; then
    cat /tmp/darsjo-pg.log >&2 || true
    exit 1
  fi
  export DATABASE_URL="postgres://darsjo@127.0.0.1:5432/postgres"
fi

# Reset the demo portal database/files on every deploy.
(
  cd /app/portal
  exec node seed_demo.js
)

# The portal stays on loopback; the public port is served by the proxy.
(
  cd /app/portal
  export HOST=127.0.0.1
  export PORT=8090
  exec node server.js
) &

# Next.js also moves to loopback so the proxy can own the public $PORT.
(
  cd /app/web
  export HOSTNAME=127.0.0.1
  export PORT=3001
  exec node server.js
) &

export PROXY_PORT="${PORT:-3000}"
export PORTAL_URL="http://127.0.0.1:8090"
export WEB_URL="http://127.0.0.1:3001"
exec node /app/web-demo-proxy.js
