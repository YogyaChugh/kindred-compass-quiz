#!/usr/bin/env bash
# Checks the database access rules against a throwaway local Postgres (never the live project).
# Usage: PGHOST=/tmp PGPORT=5432 PGUSER=postgres supabase/tests/security/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mig="$here/../../migrations"
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -f "$here/00_roles.sql" 2>/dev/null || true
for db in kc_before kc_after; do
  $P -d postgres -c "drop database if exists $db" -c "create database $db"
  $P -d $db -f "$here/01_grants.sql" -f "$mig/20260324092932_ccb700df-3044-412a-9822-4c81bf5602c4.sql" -f "$here/10_live_columns.sql"
done
$P -d kc_before -c "create table public.leads(id int)"
$P -d kc_after -f "$mig/20261221120000_lock_down_chat_tables_and_add_leads.sql"
echo "== Before the fix"; psql -q -d kc_before -v expect_read=true -f "$here/check.sql" | grep -E "PASS|FAIL" | head -3
echo "== After the fix";  out=$(psql -q -d kc_after -v expect_read=false -f "$here/check.sql"); echo "$out" | grep -E "PASS|FAIL"
! echo "$out" | grep -q FAIL
