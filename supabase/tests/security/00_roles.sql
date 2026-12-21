-- Supabase's API roles, simplified, for a throwaway local Postgres. Run once per cluster.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
