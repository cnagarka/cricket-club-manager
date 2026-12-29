#!/usr/bin/env bash
# Run from the repository root against the disposable CI PostgreSQL service only.
set -euo pipefail
export LC_ALL=C
shopt -s nullglob

bootstrap=supabase/tests/bootstrap_ci.sql
migrations=(supabase/migrations/*.sql)
tests=()
for file in supabase/tests/*.sql; do
  [[ "$file" == "$bootstrap" ]] || tests+=("$file")
done

if [[ ! -f "$bootstrap" ]]; then
  echo "Missing CI bootstrap SQL: $bootstrap" >&2
  exit 1
fi
if (( ${#migrations[@]} == 0 || ${#tests[@]} == 0 )); then
  echo "Expected at least one migration and one SQL regression test." >&2
  exit 1
fi

# Apply the bootstrap exactly once, then migrations, then independent regression tests.
# Restrict the connection to the local service; disable startup files and password prompts.
for file in "$bootstrap" "${migrations[@]}" "${tests[@]}"; do
  echo "Running $file"
  psql -X -w -h 127.0.0.1 -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -f "$file"
done
