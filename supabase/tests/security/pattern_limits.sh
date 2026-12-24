#!/usr/bin/env bash
# Checks the pattern chat's counters and email list against a throwaway local Postgres (never the live project).
# Usage: PGHOST=/tmp PGPORT=5432 PGUSER=postgres supabase/tests/security/pattern_limits.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db=kc_limits
sql="psql -v ON_ERROR_STOP=1 -qAt -d $db"
psql -q -d postgres -f "$here/00_roles.sql" 2>/dev/null || true
psql -q -d postgres -c "drop database if exists $db" -c "create database $db"
# Like Supabase: whatever is added to public is open to visitors unless it is closed.
$sql -c "alter default privileges in schema public grant all on functions to anon, authenticated, service_role"
for _ in 1 2; do $sql -f "$here/../../migrations/20261224060000_pattern_chat_limits.sql" -f "$here/../../migrations/20261224070000_pattern_chat_emails.sql" 2>/dev/null; done

failed=0
is() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1 (got: $2)"; failed=1; fi; }
as() { $sql -c "set role $1" -c "$2" 2>&1 | grep -o "permission denied" | head -1 || true; }

for role in anon authenticated; do
  is "$role can't count" "$(as $role "select public.pattern_count('a', 60)")" "permission denied"
  is "$role can't read" "$(as $role "select * from pattern_private.counts")" "permission denied"
  is "$role can't write" "$(as $role "delete from pattern_private.counts")" "permission denied"
  is "$role can't add an address" "$(as $role "select public.pattern_keep_email('a@b.co')")" "permission denied"
  is "$role can't read addresses" "$(as $role "select * from pattern_private.emails")" "permission denied"
done
count() { $sql -c "set role service_role" -c "select public.pattern_count('$1', $2, $3)"; }
is "the server counts up" "$(count k 60 1)$(count k 60 1)$(count k 60 -1)" "121"
count old -5 7 >/dev/null
is "an expired count starts again" "$(count old 60 1)" "1"
seq 100 | xargs -P 10 -I{} $sql -c "set role service_role" -c "select public.pattern_count('busy', 60)" >/dev/null
is "100 at once are all counted" "$(count busy 60 0)" "100"
for _ in 1 2; do $sql -c "set role service_role" -c "select public.pattern_keep_email('a@b.co')" >/dev/null; done
is "the server keeps an address once" "$($sql -c "select count(*) from pattern_private.emails")" "1"
exit $failed
