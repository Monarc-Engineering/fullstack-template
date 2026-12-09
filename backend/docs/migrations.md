---
topic: migrations
last_verified: 2026-12-09
sources:
  - cmd/migrate/main.go
  - internal/infrastructure/database/migrations/embed.go
  - internal/infrastructure/database/migrations/
  - Makefile
---

# Migrations

## Tool
goose v3 (`github.com/pressly/goose/v3`).
Entry point: `cmd/migrate/main.go` — a thin wrapper that reuses `postgres.NewPostgresDB` and reads the same database settings as the server through `postgres.ConfigFromEnv`: `DATABASE_URL` when set, otherwise the `BLUEPRINT_DB_*` vars. No separate goose binary installation needed.

The SQL files are compiled into the binary (`migrations.FS`, `//go:embed *.sql` in `internal/infrastructure/database/migrations/embed.go`), so a built `migrate` runs from any directory — this is how the production image runs migrations without the source tree. `create` is the exception: it writes a new file to `internal/infrastructure/database/migrations/` and must be run from `backend/` (as `make migrate-create` does). `go run` rebuilds the binary each time, so new files are picked up locally without extra steps. `embed_test.go` fails if a `.sql` file on disk is missing from the embedded set.

## File location
`backend/internal/infrastructure/database/migrations/` — SQL files only. Naming: `YYYYMMDDHHMMSS_<slug>.sql`, created automatically by `make migrate-create`.

## Makefile targets
| Target | What it does |
|---|---|
| `make migrate-create name=<slug>` | Create a new timestamped SQL file in `internal/infrastructure/database/migrations/` |
| `make migrate-status` | Show applied vs. pending migrations |
| `make migrate-up` | Apply all pending migrations |
| `make migrate-up-one` | Apply only the next pending migration |
| `make migrate-down` | Roll back the last applied migration |
| `make migrate-down-to version=N` | Roll back to a specific version number |
| `make migrate-reset` | Roll back all migrations to version 0 |
| `make migrate-version` | Print the current schema version |
| `make seed` | Fill the local database with demo data (`cmd/seed`, `internal/seed`); run after `migrate-up` |

## Seeding

`make seed` runs `cmd/seed`, which upserts demo data through the same repositories the API uses (`internal/seed.Run`). Every step is idempotent — keyed on stable ids (`seed-*` Firebase UIDs) — so it can run any time and only updates the same rows. It refuses `ENV=staging` or `ENV=production`.

Extend `seed.Run` as the schema grows, and keep new steps idempotent. `internal/seed/seed_test.go` starts Postgres, applies the real migrations from `migrations.FS`, and runs the seed twice — so a migration that breaks the seed fails the build.

## SQL migration format
Each file must have exactly one `-- +goose Up` annotation. `-- +goose Down` is optional but should always be included.

```sql
-- +goose Up
CREATE TABLE users (
    id         BIGSERIAL    PRIMARY KEY,
    email      TEXT         NOT NULL UNIQUE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE users;
```

Rules:
- Every statement must end with `;`
- DDL only — no application data mutations in migrations, with one exception: `UPDATE` backfills are permitted as a step between `ADD COLUMN` (nullable) and `SET NOT NULL` (see pattern below)
- For multi-statement blocks (PL/pgSQL), wrap with `-- +goose StatementBegin` / `-- +goose StatementEnd`
- Avoid `-- +goose NO TRANSACTION` unless the statement genuinely cannot run in a transaction (e.g. `CREATE INDEX CONCURRENTLY`)

## Adding a NOT NULL column to an existing table
When adding a `NOT NULL` column to a table that may already have rows, follow the three-step pattern from `20260623063851_add_user_profile.sql`:

```sql
-- +goose Up
-- Step 1: add as nullable
ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid TEXT;

-- Step 2: backfill existing rows so SET NOT NULL will succeed
UPDATE users SET firebase_uid = 'legacy-' || id::text WHERE firebase_uid IS NULL;

-- Step 3: apply the constraint and unique index
ALTER TABLE users ALTER COLUMN firebase_uid SET NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_firebase_uid_key UNIQUE (firebase_uid);

-- +goose Down
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_firebase_uid_key;
ALTER TABLE users DROP COLUMN IF EXISTS firebase_uid;
```

This avoids the `ERROR: column contains null values` failure that occurs when you add a `NOT NULL` column with no default and the table is non-empty.

## Workflow for any new table
1. `make migrate-create name=add_<table>` — generates the timestamped file
2. Fill in `CREATE TABLE` (Up) and `DROP TABLE` (Down)
3. `make migrate-up` — applies to local DB
4. Build the repository layer against the new schema
5. `make itest` to verify integration tests pass

## Go migrations — not supported
Go migrations require the migration functions to be registered and compiled into the binary. `go run ./cmd/migrate` produces a fresh binary on each invocation with no registered functions. Use SQL migrations for all schema changes.

## Testcontainers and migrations
Repository integration tests do **not** run goose migrations (the seed test is the exception — it checks the seed against the real schema). Testcontainers starts a blank Postgres instance; tests create their own schema via `testDB.Exec(...)` in `TestMain` or per-test setup. This keeps tests independent of migration history and fast.

## Goose tracking table
Goose creates `goose_db_version` in the schema set by `BLUEPRINT_DB_SCHEMA`, or by `DATABASE_URL`'s own `search_path` (via `search_path` in the connection string). Never modify this table manually.

## Hard rules
- No DDL inside Go code — `CREATE TABLE` belongs in a migration file, not in a repository method
- No Go migration files — SQL only
- Never edit or delete an applied migration — add a new one to correct it
