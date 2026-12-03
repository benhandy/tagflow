#!/usr/bin/env bash
set -euo pipefail

psql -v ON_ERROR_STOP=1 -d postgres <<'SQL'
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tagflow_test') THEN
        CREATE ROLE tagflow_test LOGIN PASSWORD 'test-only-database-password';
    ELSE
        ALTER ROLE tagflow_test LOGIN PASSWORD 'test-only-database-password';
    END IF;
END
$$;

SELECT 'CREATE DATABASE tagflow_test OWNER tagflow_test'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'tagflow_test')
\gexec

ALTER DATABASE tagflow_test OWNER TO tagflow_test;
SQL
