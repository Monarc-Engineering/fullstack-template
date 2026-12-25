# Deployment Runbook

Operational guide for deploying and maintaining the fullstack template in staging and production.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Environment variables](#environment-variables)
- [First-time production setup](#first-time-production-setup)
- [Pre-launch checklist](#pre-launch-checklist)
- [Triggering a deploy](#triggering-a-deploy)
- [Deploying the backend](#deploying-the-backend)
- [Deploying the web app](#deploying-the-web-app)
- [Deploying the mobile app](#deploying-the-mobile-app)
- [Database migrations](#database-migrations)
- [Secrets management](#secrets-management)
- [Rollback procedures](#rollback-procedures)
- [Monitoring and alerting](#monitoring-and-alerting)
- [Common operations](#common-operations)

---

## Prerequisites

| Tool | Purpose | Min version |
|---|---|---|
| Docker | Local Postgres + Prometheus/Grafana | 24 |
| Go | Build the backend binary | 1.26 |
| Node.js | Build the web app | 22 |
| pnpm | Web package manager | any |
| `gh` CLI | GitHub operations | 2 |
| `psql` | Database access / inspection | any |

Production accounts required:
- **Google Firebase** project with Authentication enabled
- **Cloudflare R2** bucket (if file storage is used)
- **Sentry** project for error tracking (optional)
- **Mailjet** account for transactional email (optional)
- A PostgreSQL host: [Supabase](https://supabase.com), [Neon](https://neon.tech), [AWS RDS](https://aws.amazon.com/rds/), or [Railway](https://railway.app)
- A Redis host: [Upstash](https://upstash.com), [Redis Cloud](https://redis.com/redis-enterprise-cloud/), or [Railway](https://railway.app)

---

## Environment variables

### Backend (`backend/.env` → production secrets manager)

| Variable | Required | Description |
|---|---|---|
| `PORT` | Yes | HTTP server port (default `8080`) |
| `ENV` | Yes | `local` / `staging` / `production` |
| `DATABASE_URL` | One of | Full PostgreSQL URL — most platforms inject it. Replaces the five `BLUEPRINT_DB_*` connection fields when set |
| `BLUEPRINT_DB_HOST` | One of | PostgreSQL host |
| `BLUEPRINT_DB_PORT` | One of | PostgreSQL port (default `5432`) |
| `BLUEPRINT_DB_DATABASE` | One of | Database name |
| `BLUEPRINT_DB_USERNAME` | One of | Database user |
| `BLUEPRINT_DB_PASSWORD` | One of | Database password |
| `BLUEPRINT_DB_SSLMODE` | No | `disable` (local default) / `require` (production). With `DATABASE_URL`, only fills in an `sslmode` the URL lacks |
| `FIREBASE_PROJECT_ID` | Yes | Firebase project ID |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Yes | Service account key (single-line JSON) |
| `REDIS_URL` | No | Redis connection URL — omit to disable cache/queues |
| `CORS_ALLOWED_ORIGINS` | Yes | Comma-separated list, e.g. `https://app.example.com` |
| `TRUSTED_PROXIES` | No | IPs/CIDRs allowed to report the client IP. Default (private networks) suits most platforms; behind Cloudflare or another public CDN, list its ranges; `none` trusts no proxy |
| `SENTRY_DSN` | No | Sentry DSN — omit to disable |
| `ADMIN_EMAILS` | No | Comma-separated admin emails (verified only) for `/api/v1/admin`; empty = no admins |
| `POSTHOG_PROJECT_TOKEN` / `POSTHOG_HOST` | No | PostHog server-side product events; the host is required with the token (`backend/docs/analytics.md`) |
| `RATE_LIMIT_RPS` | No | Requests/sec per IP (default: disabled) |
| `MAILJET_API_KEY` | No | Mailjet API key — omit to disable email |
| `R2_ACCOUNT_ID` | No | Cloudflare R2 account ID — omit to disable storage |

### Web (`web/.env.local` → Vercel environment variables)

| Variable | Required | Description |
|---|---|---|
| `FIREBASE_PROJECT_ID` | Yes | Same project as backend |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Yes | Same service account as backend |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase client config |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Firebase client config |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase client config |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | For Google sign-in | The Web client Firebase created (`web/docs/auth.md`) |
| `BACKEND_URL` | Yes | Go backend URL (server-side only) |
| `NEXT_PUBLIC_BACKEND_URL` | Yes | Go backend URL (client-side) |
| `NEXT_PUBLIC_SITE_URL` | Yes (production) | Canonical URL, e.g. `https://app.example.com` — metadata, robots.txt, sitemap, manifest |
| `NEXT_PUBLIC_NO_INDEX` | Staging | `true` keeps search engines out of the deployment |
| `NEXT_PUBLIC_SENTRY_DSN` | No | Sentry DSN |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` / `NEXT_PUBLIC_POSTHOG_HOST` | No | PostHog product analytics — production only; both unset turns it off (`web/docs/analytics.md`) |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | No | `staging` on the staging deployment; defaults to the platform's environment |
| `SENTRY_ORG` / `SENTRY_PROJECT` / `SENTRY_AUTH_TOKEN` | No | Build-time only: upload source maps so stack traces show your code |

---

## First-time production setup

### 1. Provision infrastructure

```bash
# PostgreSQL — example using Supabase CLI
supabase init && supabase start   # local reference
# For production: create a Supabase project at supabase.com

# Redis — example using Upstash
# Create a database at upstash.com → copy the Redis URL
```

### 2. Create Firebase project

1. Go to [Firebase Console](https://console.firebase.google.com) → Add project.
2. Enable **Authentication** → Sign-in methods → Google + Email/Password.
3. Add an Android app: package `com.company.template` → download `google-services.json`.
4. Add a web app → copy the client config into `web/.env.local`.
5. Project settings → Service accounts → Generate new private key → download JSON.
6. Minify to a single line: `jq -c . < service-account.json` → set as `FIREBASE_SERVICE_ACCOUNT_JSON`.

7. For Google sign-in on the web, open Google Cloud console → APIs & Services → Credentials → the Web client Firebase created:
   - Copy its ID and secret into `NEXT_PUBLIC_GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
   - Under **Authorised redirect URIs**, add `<origin>/login/google` for `http://localhost:3000`, staging and production.

### 3. Apply database migrations

With a pre-deploy command configured (see [Platform recipes](#platform-recipes)), the first deploy migrates the database by itself — skip this step. To run migrations by hand instead, from a machine that can reach the database:

```bash
# Point to production DB — either one URL…
export DATABASE_URL='postgres://<prod-user>:<prod-password>@<prod-host>:5432/<prod-db>?sslmode=require'
# …or the separate fields:
export BLUEPRINT_DB_HOST=<prod-host>
export BLUEPRINT_DB_USERNAME=<prod-user>
export BLUEPRINT_DB_PASSWORD=<prod-password>
export BLUEPRINT_DB_DATABASE=<prod-db>
export BLUEPRINT_DB_SSLMODE=require

cd backend && make migrate-up
```

### 4. Deploy backend (first time)

See [Deploying the backend](#deploying-the-backend).

---

## Pre-launch checklist

Run through this before going live with any project based on this template.

### Configuration
- [ ] `NEXT_PUBLIC_SITE_URL` is the production URL, and staging sets `NEXT_PUBLIC_NO_INDEX=true` (check `/robots.txt` on each)
- [ ] Google sign-in is configured: the client ID and secret are set, and `<origin>/login/google` is an authorised redirect URI on staging and production
- [ ] `ENV` is set to `production` — enables JSON logging and disables `/debug/pprof` and `/admin/queues`
- [ ] `CORS_ALLOWED_ORIGINS` lists your exact domain(s) — never `*` in production
- [ ] `BLUEPRINT_DB_SSLMODE` is `require`
- [ ] `RATE_LIMIT_RPS` is configured to a sensible value for your expected traffic

### Infrastructure
- [ ] Database backups are enabled on your PostgreSQL host (Supabase, Neon, and RDS all have this in their dashboard — turn it on)
- [ ] The platform runs `/migrate up` as its pre-deploy step (see [Platform recipes](#platform-recipes)), or you run `make migrate-up` against production before every deploy that includes migrations
- [ ] The API's request log shows real client IPs, not a proxy address (otherwise set `TRUSTED_PROXIES`)
- [ ] If using R2 file uploads, CORS rules on the R2 bucket allow requests from your web domain

### Firebase
- [ ] Firebase Authentication is enabled with only the sign-in methods your app uses
- [ ] Firebase security rules are reviewed (default rules may be too permissive)
- [ ] `FIREBASE_SERVICE_ACCOUNT_JSON` in production is the production project's key, not a dev key

### Observability
- [ ] `SENTRY_DSN` (backend) and `NEXT_PUBLIC_SENTRY_DSN` (web) are set — you want errors reported from day one
- [ ] The `/health` endpoint returns `200` after deploying (confirms DB connectivity)
- [ ] Grafana is accessible and the **Backend Overview** dashboard shows live data (`http://<host>:3001`)

### Mobile (if shipping Android)
- [ ] `google-services.json` in the release build points to the production Firebase project
- [ ] Release APK/AAB is signed with the production keystore (not the debug keystore)
- [ ] Staged rollout is configured in Google Play Console before full release

---

## Triggering a deploy

This template uses two branches as deploy triggers, kept separate from `main`:

| Branch | Advances | Trigger |
|---|---|---|
| `staging` | Automatically, on every merge to `main` | GitHub Actions (`.github/workflows/sync-staging.yml`) |
| `production` | Manually, whenever you choose | `make deploy-prod` |

Configure your hosting platforms (Vercel, Railway, Fly.io, etc.) to auto-deploy from these branches — `staging` for the staging environment, `production` for production — rather than from `main`. That way merges to `main` land safely, staging always reflects the latest `main`, and a production deploy only fires when you explicitly advance `production`.

Each push to these branches also publishes the backend image (`.github/workflows/backend-image.yml`) to GitHub Container Registry, tagged with the branch and the commit:

```
ghcr.io/<owner>/<repo>/backend:staging      ghcr.io/<owner>/<repo>/backend:sha-<commit>
ghcr.io/<owner>/<repo>/backend:production
```

Platforms that deploy a prebuilt image (Fly.io, Cloud Run, ECS, Kubernetes, a VPS) pull a tag from there; platforms that build from git (Railway, Render) ignore it. The workflow never contacts a hosting provider. In a private repository the package is private too — give the platform a registry token with `read:packages`. On pull requests the same workflow only builds the image, migrates a throwaway Postgres with it and checks `/health`; nothing is pushed.

### Staging (automatic)

`.github/workflows/sync-staging.yml` runs on every push to `main` (i.e. every merge) and calls `scripts/sync-staging.sh`, which:

1. Fetches `origin/main` and `origin/staging`.
2. Checks out (or creates) a local `staging` branch reset to `origin/staging`.
3. Rebases it onto `origin/main`.
4. Force-pushes `staging` with `--force-with-lease`.

There is no confirmation prompt — unlike production, staging is meant to always match `main`. If the rebase hits a conflict (only possible if someone committed directly to `staging`), the job aborts the rebase and fails without pushing; fix it manually with the same commands `scripts/sync-staging.sh` prints on failure, or delete stray commits from `staging` so it stops diverging from `main`.

You can also trigger the workflow manually from the **Actions** tab (`workflow_dispatch`), or run `bash scripts/sync-staging.sh` locally.

**The workflow checks out with a personal access token (PAT), not the default `GITHUB_TOKEN`.** This matters because of GitHub's built-in loop-prevention rule: pushes made with the default `GITHUB_TOKEN` do **not** trigger other `on: push` workflows. If your CD workflow deploys on `push: branches: [staging]`, a `GITHUB_TOKEN`-authenticated push here would update the `staging` ref without ever firing that deploy — it would look like the sync succeeded but nothing would actually deploy. A PAT belonging to a real account avoids that.

To set it up:
1. Generate a PAT with push access to this repo — a fine-grained token scoped to this repo with **Contents: Read and write** is enough; a classic token needs the `repo` scope.
2. Add it as a repository secret named `SYNC_STAGING_PAT` (**Settings → Secrets and variables → Actions → New repository secret**).
3. If `staging` is a protected branch, make sure the PAT's account is allowed to bypass (or is exempt from) those protection rules, otherwise the force-push will still be rejected.

The commit identity used for the sync (`git config user.name`/`user.email`) is resolved from `github.actor` — whoever triggered the workflow (typically whoever merged the PR) — not hardcoded, so this works the same for any fork of this template.

### Production (manual)

Advance `production` to match `main` with:

```bash
make deploy-prod
```

This runs `scripts/deploy-prod.sh` (macOS/Linux) or `scripts/deploy-prod.ps1` (Windows) via the `deploy-prod` Makefile target, which handles both platforms automatically. The script:

1. Aborts if the working tree is dirty — commit, stash, or discard changes first.
2. Fetches `origin/main` and `origin/production`.
3. Checks out (or creates) a local `production` branch reset to `origin/production`.
4. Rebases it onto `origin/main`.
5. Shows the commits about to ship and prompts `Continue? [y/N]` before pushing.
6. Force-pushes `production` with `--force-with-lease` (never a bare `--force`), so the push fails instead of clobbering someone else's work if `production` moved remotely since the last fetch.

Set `CONFIRM=yes` to skip the interactive prompt (e.g. from CI):

```bash
CONFIRM=yes make deploy-prod
```

If the rebase hits conflicts, the script leaves the branch mid-rebase and prints next steps — resolve the conflicts, then run `git rebase --continue` followed by `git push --force-with-lease origin production`, or `git rebase --abort` to back out. The original branch is restored automatically on both success and abort.

`make deploy-prod` only advances the branch — it does not build anything or talk to a platform itself. Migrations run as the platform's pre-deploy step if you configured one ([Platform recipes](#platform-recipes)); otherwise apply pending migrations against production **before** running it — see [Database migrations](#database-migrations).

---

## Deploying the backend

The template does not pick a host. Whatever runs the backend needs the same five things — the **deploy contract**:

| | What the platform needs |
|---|---|
| **Image** | Build `backend/Dockerfile` (context `backend/`), or pull `ghcr.io/<owner>/<repo>/backend:<branch \| sha-…>` — see [Triggering a deploy](#triggering-a-deploy) |
| **Start command** | `/api` (the image default). Listens on `$PORT`, default `8080` |
| **Pre-deploy command** | `/migrate up`, run inside the platform's network with the API's env, before the new version takes traffic. A failure must stop the deploy |
| **Health checks** | Readiness / deploy check: `GET /health` — `200` when the database answers, `503` when it doesn't. Liveness (restart) check, where the platform has one: `GET /livez` — `200` whenever the process answers, so a database outage doesn't restart every instance |
| **Env** | `DATABASE_URL` (or `BLUEPRINT_DB_*`), `ENV=staging\|production`, `CORS_ALLOWED_ORIGINS`, plus the optional services you use — see [Environment variables](#environment-variables). Behind a CDN with public addresses, set `TRUSTED_PROXIES` |

The process stops gracefully on `SIGTERM`, which every platform below sends before stopping a container: in-flight requests get `SHUTDOWN_TIMEOUT` (default `5s`) to finish. Keep it under the platform's grace period.

Running migrations as the platform's pre-deploy step, rather than from CI or a laptop, keeps the database private: nothing outside the platform needs to reach it, and no production database URL has to live in GitHub secrets.

Choose one deployment model:

### Option A — Docker (recommended)

`backend/Dockerfile` builds a small, non-root, shell-less image (distroless) holding two static binaries:

| Binary | Purpose |
|---|---|
| `/api` | The HTTP server — the image's default command. Listens on `$PORT` (default `8080`). |
| `/migrate` | The goose CLI with every SQL migration embedded. Run `/migrate up` before the new version takes traffic. |

```bash
cd backend
docker build -t backend:local .

# Same env as the API; DATABASE_URL or the BLUEPRINT_DB_* fields
docker run --rm -e DATABASE_URL backend:local /migrate up
docker run --rm -p 8080:8080 -e DATABASE_URL -e ENV=production backend:local
```

The build context is `backend/`; `.dockerignore` keeps `.env` files and local tooling out of it. Base images are pinned by digest and kept current by Renovate.

### Option B — Binary on a VM

```bash
cd backend
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -o server-linux ./cmd/api
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -o migrate-linux ./cmd/migrate   # migrations embedded
scp server-linux migrate-linux user@host:/opt/app/
ssh user@host "cd /opt/app && ./migrate-linux up && systemctl restart app"
```

### Environment injection

Inject all backend environment variables as process environment (not a `.env` file) in production. Most PaaS platforms have a secrets/env UI. For self-hosted, use systemd `EnvironmentFile` or a secrets manager (AWS SSM, Doppler, 1Password Secrets Automation).

### Platform recipes

Each recipe maps the deploy contract onto one platform. The config files live in [`deploy/examples/`](deploy/examples/) — outside `backend/` and the repository root, so no platform picks one up by accident. Copy the one you need to where the recipe says. Use one recipe per environment: `staging` and `production` branches, or `:staging` and `:production` image tags.

After the first deploy, check the client IP: send a request from your own machine and look at the `ip` field of the API's request log. If it shows a proxy address instead of yours, add that proxy's range to `TRUSTED_PROXIES`.

#### Railway

Builds from git.

1. New service from this repo; **Settings → Root Directory** `/backend`; deploy branch `production` (a second service on `staging` for staging).
2. Copy `deploy/examples/railway.json` to `backend/railway.json`. It builds the Dockerfile, runs `/migrate up` as the pre-deploy command, and health-checks `/health`.
3. Add a Postgres service and set the backend's `DATABASE_URL` to the reference variable `${{Postgres.DATABASE_URL}}`. Railway sets `PORT`.

#### Render

Builds from git.

1. Copy `deploy/examples/render.yaml` to the repository root as `render.yaml`, then **New → Blueprint** in the dashboard. It creates the web service and a Postgres database, wires `DATABASE_URL`, and prompts for the `sync: false` variables.
2. `preDeployCommand: /migrate up` needs a paid instance type. On the free type, delete that line and run `/migrate up` from the service's shell before deploying.

#### Fly.io

Builds with `fly deploy`, or deploys the GHCR image.

1. Copy `deploy/examples/fly.toml` to `backend/fly.toml` and set `app`. `release_command = "/migrate up"` runs in a temporary Machine with the app's secrets before the new version starts.
2. `fly postgres create` (or any Postgres), then `fly secrets set DATABASE_URL=... CORS_ALLOWED_ORIGINS=...`.
3. From `backend/`: `fly deploy`. To ship the CI-built image instead: `fly deploy --image ghcr.io/<owner>/<repo>/backend:production`.

Fly's proxy reaches the app from private `fdaa::` addresses, which the default `TRUSTED_PROXIES` covers.

#### Google Cloud Run

Deploys an image from Artifact Registry.

```bash
IMAGE=REGION-docker.pkg.dev/PROJECT/REPO/backend:$(git rev-parse --short HEAD)
gcloud builds submit backend --tag "$IMAGE"

# Migrations as a Cloud Run job, executed before each service deploy
gcloud run jobs deploy backend-migrate --image "$IMAGE" --command /migrate --args up \
  --set-secrets DATABASE_URL=database-url:latest --region REGION
gcloud run jobs execute backend-migrate --wait --region REGION

gcloud run deploy backend --image "$IMAGE" --region REGION \
  --set-env-vars ENV=production,CORS_ALLOWED_ORIGINS=https://app.example.com \
  --set-secrets DATABASE_URL=database-url:latest
```

Cloud Run sets `PORT`. Reach Cloud SQL through its connector or private IP. Check the client IP as described above, and set `TRUSTED_PROXIES` to the front end's range if the log shows it.

#### A VPS with Docker Compose

Pulls the GHCR image.

1. Copy `deploy/examples/docker-compose.prod.yml` to the server, set the image to your repository's, and put the API's environment in a `backend.env` next to it.
2. `POSTGRES_PASSWORD=... docker compose -f docker-compose.prod.yml up -d`. The `migrate` service runs `/migrate up` to completion before `api` starts, on every `up`.
3. Put a TLS reverse proxy (Caddy, nginx) on the host in front of `127.0.0.1:8080`. It reaches the container from a private Docker address, which the default `TRUSTED_PROXIES` covers.

To deploy a new version: `docker compose -f docker-compose.prod.yml pull && docker compose -f docker-compose.prod.yml up -d`.

#### Kubernetes and anything else

Run the image's `/migrate up` as a Job (or an init step of your release tooling) before rolling out a Deployment that runs `/api` with a readiness probe on `/health` and a liveness probe on `/livez`. Set `terminationGracePeriodSeconds` above `SHUTDOWN_TIMEOUT`.

---

## Deploying the web app

### Vercel (recommended)

```bash
# Install Vercel CLI once
pnpm add -g vercel

cd web
vercel --prod
```

Set all environment variables in the Vercel dashboard under **Settings → Environment Variables**. Variables prefixed `NEXT_PUBLIC_` are embedded at build time.

### Self-hosted (Docker / Railway)

```bash
cd web
pnpm build          # outputs .next/
# Use the official Next.js Docker image or a Dockerfile with `next start`
```

The `BACKEND_URL` must be the internal URL of the backend container (e.g. `http://backend:8080`) when both run in the same Docker network.

---

## Deploying the mobile app

### Debug APK (internal testing)

```bash
cd mobile
./gradlew assembleDebug
# Output: app/build/outputs/apk/debug/app-debug.apk
```

### Release APK / AAB (Google Play)

1. Generate a signing keystore (once):
   ```bash
   keytool -genkey -v -keystore release.jks -alias release -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Add signing config to `mobile/app/build.gradle.kts` (do not commit the keystore).
3. Build signed release bundle:
   ```bash
   cd mobile
   ./gradlew bundleRelease
   # Output: app/build/outputs/bundle/release/app-release.aab
   ```
4. Upload the `.aab` to [Google Play Console](https://play.google.com/console).

### CI signing (GitHub Actions)

Store the keystore as a base64 secret:
```bash
base64 -w 0 release.jks > release.jks.b64
# Add content as GitHub secret KEYSTORE_BASE64
```

In the workflow:
```yaml
- name: Decode keystore
  run: echo "${{ secrets.KEYSTORE_BASE64 }}" | base64 -d > mobile/app/release.jks
```

---

## Database migrations

**Rule: always apply migrations before the new backend version takes traffic.** The usual way is the platform's pre-deploy step running the image's `/migrate up` (see [Platform recipes](#platform-recipes)). The `make` targets below run the same migrations from a checkout — for local work, or by hand against a database you can reach.

The previous version keeps serving while a migration runs, so each migration must work with both the old and the new code (see [Zero-downtime migrations](#zero-downtime-migrations)).

```bash
# Check pending migrations
cd backend && make migrate-status

# Apply all pending migrations
cd backend && make migrate-up

# Apply only the next migration (safer for large schemas)
cd backend && make migrate-up-one

# Roll back the last migration
cd backend && make migrate-down

# View current version
cd backend && make migrate-version
```

**Never edit or delete an applied migration.** If a migration was applied incorrectly, add a new migration to correct it.

### Zero-downtime migrations

For tables with millions of rows, prefer:
1. Additive changes first (add nullable column, add index `CONCURRENTLY`).
2. Deploy code that handles both old and new schema.
3. Backfill data in batches.
4. Add `NOT NULL` constraint in a separate migration after backfill.

---

## Secrets management

### Local development

Copy `.env.example` to `.env` (backend) and `.env.local` (web). Never commit either file.

```bash
cp backend/.env.example backend/.env
cp web/.env.example web/.env.local
```

### Staging / production

| Platform | Recommended approach |
|---|---|
| Vercel | Environment Variables UI → mark secrets as "Production" only |
| Railway | Variables tab per service |
| Fly.io | `fly secrets set KEY=value` |
| AWS | SSM Parameter Store + IAM role |
| Self-hosted | Doppler, 1Password Secrets, or `systemd EnvironmentFile` |

**Rotation procedure:**
1. Generate new secret value.
2. Add new value to secrets manager.
3. Redeploy the service (picks up new value from environment).
4. Revoke the old value.

---

## Rollback procedures

### Backend rollback

```bash
# Every published image is also tagged with its commit: redeploy an earlier one
docker pull ghcr.io/<owner>/<repo>/backend:sha-<previous-commit>
# Point the platform at that tag (or use its own rollback, e.g. Railway/Render "Redeploy", `fly releases`)
```

If the new version introduced a migration that needs to be undone:
```bash
cd backend && make migrate-down   # rolls back last applied migration
# Then redeploy previous binary
```

### Web rollback

On Vercel: **Deployments** tab → select the previous successful deployment → **Promote to Production**.

On self-hosted: redeploy the previous Docker image or binary.

### Mobile rollback

Mobile apps cannot be forced-rollback for users who have already updated. Options:
- Use a **feature flag** to disable the problematic feature remotely.
- Release a hotfix version to the Play Store (fastest path: ~1-2 hrs for expedited review).
- Halt the staged rollout in Google Play Console before it reaches 100%.

---

## Monitoring and alerting

### Prometheus + Grafana (local / self-hosted)

```bash
cd backend && make docker-run   # starts Postgres + Prometheus + Grafana
```

- Prometheus: `http://localhost:9090`
- Grafana: `http://localhost:3001` (default credentials: `admin` / `admin`, override with `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD`)
- Metrics endpoint: `http://localhost:8080/metrics` (restricted to loopback/private IPs in production)

### Sentry error tracking

Set `SENTRY_DSN` (backend) and `NEXT_PUBLIC_SENTRY_DSN` (web). With them set:

- **Backend:** handler panics (with stack traces), request traces (10% in staging/production) and logged warnings/errors, tagged with `ENV` and the image's commit (`SENTRY_RELEASE`). See `backend/docs/observability.md`.
- **Web:** browser, Server Component, route-handler and Server Action errors, traces, logs and Session Replay (masked). See `web/docs/observability.md`.

Neither side sends IP addresses, cookies or request bodies. To check it works after a deploy, trigger an error on purpose (e.g. throw from a test page) and confirm it arrives with the right environment.

### pprof profiling

Available at `/debug/pprof/` — always restricted to loopback and RFC 1918 addresses:

```bash
# CPU profile (30 s)
go tool pprof http://localhost:8080/debug/pprof/profile

# Heap snapshot
go tool pprof http://localhost:8080/debug/pprof/heap

# Goroutine dump
curl http://localhost:8080/debug/pprof/goroutine?debug=1
```

---

## Common operations

### Restart the backend

```bash
# Docker / Railway / Fly.io
docker restart <container>
# or trigger a redeploy in the platform UI
```

### Access the production database

```bash
psql "postgresql://<user>:<password>@<host>:5432/<database>?sslmode=require"
```

### Inspect job queues (Asynq)

In debug mode, the Asynqmon UI is at `http://localhost:8080/admin/queues`. For production, either:
- Run the backend locally pointed at the production Redis URL, or
- Use the [Asynq CLI](https://github.com/hibiken/asynq): `asynq dash --uri=<redis-url>`

### Clear Redis cache

```bash
redis-cli -u <REDIS_URL> FLUSHDB   # clears the current database only
```

### Scale the backend horizontally

The backend is stateless — multiple instances can run behind a load balancer. Ensure:
- `REDIS_URL` is set (rate limiter uses Redis for distributed counting).
- Database connection pool size (`BLUEPRINT_DB_*`) is tuned per instance.
- The load balancer forwards `X-Forwarded-For` and is listed in trusted proxies if needed.
