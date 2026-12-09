---
topic: environment
last_verified: 2026-12-10
sources:
  - .env
  - .env.example
  - internal/bootstrap/bootstrap.go
  - internal/infrastructure/database/postgres/db.go
  - pkg/firebase/admin.go
  - .golangci.yml
  - Makefile
---

# Environment Variables

## Loading mechanism
`godotenv` is loaded automatically via a blank import in `internal/bootstrap/bootstrap.go`:
```go
_ "github.com/joho/godotenv/autoload"
```
This runs on package init before any env var is read — no explicit `godotenv.Load()` call needed. Because `bootstrap` is the first package imported in `main`, `.env` is loaded before config validation runs.

## Variables reference

| Variable | Used in | Default | Description |
|---|---|---|---|
| `PORT` | `bootstrap.go` | `8080` | HTTP server listen port |
| `ENV` | `bootstrap.go` | — | Environment name (`local`, `production`) |
| `DATABASE_URL` | `postgres/db.go` (`ConfigFromEnv`) | — | Full Postgres URL, e.g. `postgres://user:pass@host:5432/db?sslmode=require`. Most hosting platforms inject this. When set it replaces the five `BLUEPRINT_DB_*` connection fields below, for both the API and `cmd/migrate`. Must use the `postgres://` or `postgresql://` scheme and name a host. |
| `BLUEPRINT_DB_HOST` | `postgres/db.go` (`ConfigFromEnv`) | — | Postgres host (**required** unless `DATABASE_URL` is set) |
| `BLUEPRINT_DB_PORT` | `postgres/db.go` (`ConfigFromEnv`) | — | Postgres port (**required** unless `DATABASE_URL` is set) |
| `BLUEPRINT_DB_DATABASE` | `postgres/db.go` (`ConfigFromEnv`) | — | Database name (**required** unless `DATABASE_URL` is set) |
| `BLUEPRINT_DB_USERNAME` | `postgres/db.go` (`ConfigFromEnv`) | — | Postgres username (**required** unless `DATABASE_URL` is set) |
| `BLUEPRINT_DB_PASSWORD` | `postgres/db.go` (`ConfigFromEnv`) | — | Postgres password (**required** unless `DATABASE_URL` is set). Any characters are safe; credentials are URL-escaped. |
| `BLUEPRINT_DB_SCHEMA` | `postgres/db.go` (`ConfigFromEnv`) | `public` | Postgres search_path schema. With `DATABASE_URL`, applied only when the URL has no `search_path`. |
| `BLUEPRINT_DB_SSLMODE` | `postgres/db.go` (`ConfigFromEnv`) | `disable` (no default with `DATABASE_URL`) | Postgres SSL mode (`disable`, `require`, `verify-full`). With `DATABASE_URL`, applied only when the URL has no `sslmode`; if neither sets it, the driver's default (`prefer`) applies. |
| `RATE_LIMIT_RPS` | `bootstrap.go` | `0` (disabled) | Max requests per second per IP. Set to `0` or omit to disable rate limiting. |
| `RATE_LIMIT_BURST` | `bootstrap.go` | `int(RPS) * 5`, min 1 | Token-bucket burst capacity. Derived as `int(RPS)*5` when omitted; clamped to 1 so fractional RPS values never block all traffic. |
| `FIREBASE_PROJECT_ID` | `bootstrap.go`, `pkg/firebase/admin.go` | — | Firebase project ID. When omitted the Firebase Admin client is not initialised and `FirebaseAuth` middleware is skipped (auth disabled). |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | `bootstrap.go`, `pkg/firebase/admin.go` | — | Raw JSON content of a Firebase service account key file. When omitted the SDK falls back to Application Default Credentials (ADC) — appropriate for GCP-hosted deployments. Only relevant when `FIREBASE_PROJECT_ID` is set. |
| `REDIS_URL` | `bootstrap.go` | — | Redis connection URL. When omitted or empty, cache/Redis initialization is skipped and the app runs without Redis. |
| `BLUEPRINT_WS_ALLOWED_ORIGIN` | `internal/transport/handlers/ws_handler.go` | — | Allowed origin for WebSocket CORS checks in staging/production. When omitted, WebSocket origin validation is skipped (local dev). |
| `SENTRY_DSN` | `bootstrap.go`, `internal/transport/handlers/routes.go` | — | Sentry error-tracking DSN. When omitted, the Sentry middleware is not registered. |
| `SENTRY_RELEASE` | read by the Sentry SDK | baked into the production image (git commit) | Release every Sentry event is tagged with. The Dockerfile sets it from the `SENTRY_RELEASE` build arg, which `backend-image.yml` passes as the commit SHA. Locally the SDK falls back to the binary's VCS revision. |
| `ADMIN_EMAILS` | `bootstrap.go` → `handlers.WithAdminEmails` | — (no admins) | Comma-separated emails allowed on `/api/v1/admin`; lower-cased and trimmed. Only **verified** emails count. See [auth](auth.md#admin-access). |
| `POSTHOG_PROJECT_TOKEN` | `bootstrap.go` | — | PostHog project token (`phc_...`). When omitted, product events are discarded (`usecase.NoAnalytics`). See [analytics](analytics.md). |
| `POSTHOG_HOST` | `bootstrap.go` | — | PostHog ingestion host, e.g. `https://eu.i.posthog.com`. **Required** when `POSTHOG_PROJECT_TOKEN` is set — it picks the data region. |
| `MAILJET_API_KEY` | `bootstrap.go` | — | Mailjet API key. When omitted (or empty), `App.EmailSender` is `nil` and no email is sent. |
| `MAILJET_SECRET_KEY` | `bootstrap.go` | — | Mailjet secret key. Must be provided alongside `MAILJET_API_KEY`. |
| `FROM_EMAIL` | `bootstrap.go` | — | Verified Mailjet sender address (e.g. `no-reply@example.com`). Required when `MAILJET_API_KEY` and `MAILJET_SECRET_KEY` are set; startup fails if omitted. |
| `FROM_NAME` | `bootstrap.go` | — | Sender display name (e.g. `MyApp`). Only read when both Mailjet credentials are set. |
| `R2_ACCOUNT_ID` | `bootstrap.go` | — | Cloudflare account ID. When omitted, `App.StorageService` is `nil` and storage routes are not registered. |
| `R2_ACCESS_KEY` | `bootstrap.go` | — | R2 API token access key. Required when `R2_ACCOUNT_ID` is set; startup fails if omitted. |
| `R2_SECRET_KEY` | `bootstrap.go` | — | R2 API token secret key. Required when `R2_ACCOUNT_ID` is set; startup fails if omitted. |
| `R2_BUCKET` | `bootstrap.go` | — | R2 bucket name. Required when `R2_ACCOUNT_ID` is set; startup fails if omitted. |
| `R2_PUBLIC_URL` | `bootstrap.go` | — | Public base URL for the R2 bucket (custom domain or `r2.dev` subdomain). Required when `R2_ACCOUNT_ID` is set; startup fails if omitted. |
| `IPAPI_KEY` | `bootstrap.go` | — | ipapi.co API key (optional). Free tier works without a key; supplying one enables higher rate limits. |
| `TRUSTED_PROXIES` | `bootstrap.go` → `handlers.WithTrustedProxies` | loopback + private ranges (`middleware.PrivateNetworks`) | Comma-separated IPs or CIDRs whose `X-Forwarded-For` / `X-Real-IP` headers are believed when working out the client IP (rate limiting, request logs, geolocation). `none` trusts no proxy. The default suits platforms whose load balancer connects from a private address (Railway, Render, Fly, Kubernetes, a local nginx). Behind a CDN with public addresses, such as Cloudflare, list its published ranges. Each entry is validated at startup. |
| `SHUTDOWN_TIMEOUT` | `bootstrap.go` → `cmd/api/main.go` | `5s` | How long in-flight requests get to finish after SIGTERM, as a Go duration (`15s`). Keep it under the platform's grace period (Cloud Run 10s, Kubernetes 30s by default). Not positive or unparsable → startup refuses. |
| `CORS_ALLOWED_ORIGINS` | `bootstrap.go` | `http://localhost:3000` | Comma-separated list of origins allowed by the CORS middleware. Parsed at startup — each entry is whitespace-trimmed. E.g. `https://app.example.com,https://staging.example.com`. |

Variables marked **required** are validated by `bootstrap.validateConfig` at startup — the process exits before attempting a DB connection if any are missing.

## `.env` file
Located at `backend/.env`. Never commit this file with real credentials.
The `.gitignore` in `backend/` excludes `.env` (verify before committing).

Docker Compose reads the same `.env` file to configure the Postgres container, so the values must be consistent between the app and Docker.

## Quality commands

| Command | What it runs |
|---|---|
| `make test` | `go test ./... -v` |
| `make itest` | `go test ./internal/infrastructure/... -v` (requires Docker) |
| `make lint` | `golangci-lint run ./...` |
| `make swagger` | regenerates `docs/swagger/` from swaggo annotations |

`make lint` uses the config in `backend/.golangci.yml`. Enabled linters: `errcheck`, `gosimple`, `govet`, `ineffassign`, `staticcheck`, `unused`, `gofmt`, `goimports`, `misspell`, `revive`, `bodyclose`, `noctx`, `exhaustive`. The `revive` `exported` rule is disabled. Run `make lint` locally before pushing; CI also runs it.

## Adding a new environment variable
1. Add to `backend/.env` with a descriptive name.
2. Read it in `internal/bootstrap/bootstrap.go` inside `loadConfig()` and store it on `Config`.
3. If required, add a `requireNonEmpty` call in `validateConfig`.
4. Document it in this file.
5. Update `docker-compose.yml` if Docker also needs it.
