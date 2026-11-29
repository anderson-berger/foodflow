#!/bin/sh
# Cria os papéis do Postgres (spec 000, 5.1). Roda uma vez por banco, como administrador.
# Local: pelo docker-entrypoint-initdb.d. CI: passo do job, com PGHOST/PGUSER/PGPASSWORD.
set -eu

: "${FOODFLOW_OWNER_PASSWORD:?defina FOODFLOW_OWNER_PASSWORD}"
: "${FOODFLOW_APP_PASSWORD:?defina FOODFLOW_APP_PASSWORD}"

export PGUSER="${PGUSER:-${POSTGRES_USER:-postgres}}"
export PGDATABASE="${PGDATABASE:-${POSTGRES_DB:-foodflow}}"

psql -v ON_ERROR_STOP=1 \
  -v owner_password="$FOODFLOW_OWNER_PASSWORD" \
  -v app_password="$FOODFLOW_APP_PASSWORD" \
  -f "${BOOTSTRAP_SQL:-/bootstrap/bootstrap.sql}"
