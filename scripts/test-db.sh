#!/usr/bin/env bash
# Applies every migration to an empty Postgres and checks who can see what.
# Uses the server in the usual PG* variables. Never point it at the live project.
set -euo pipefail
cd "$(dirname "$0")/.."
db="tfn_test_$$"
createdb "$db"
trap 'dropdb --if-exists "$db"' EXIT
for file in supabase/tests/00_stub.sql supabase/migrations/*.sql supabase/tests/90_policies.sql; do
  echo "$file"
  psql -X -q -v ON_ERROR_STOP=1 -d "$db" -f "$file"
done
echo "Database checks passed"
