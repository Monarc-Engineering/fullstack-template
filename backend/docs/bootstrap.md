---
topic: bootstrap
last_verified: 2026-12-09
sources:
  - internal/bootstrap/bootstrap.go
  - internal/server/server.go
  - cmd/api/main.go
---

# Bootstrap

## Purpose
`internal/bootstrap` owns the startup lifecycle: load config, validate it, initialise shared dependencies, and probe services for readiness. It runs before the HTTP server starts and aborts the process cleanly if anything is wrong.

## App struct
```go
type App struct {
    DB             *sql.DB
    Cache          usecase.CacheService        // nil when REDIS_URL is not set
    Enqueuer       usecase.Enqueuer            // nil when REDIS_URL is not set
    Firebase       usecase.FirebaseAdminClient // nil when FIREBASE_PROJECT_ID is not set
    FCMSender      usecase.NotificationSender  // nil when FIREBASE_PROJECT_ID is not set
    EmailSender    usecase.EmailSender         // nil when MAILJET_API_KEY is not set
    StorageService usecase.StorageService      // nil when R2_ACCOUNT_ID is not set
    GeoLocator     usecase.GeoLocator          // always initialised; free tier works without a key
    Config         Config
    Log            *slog.Logger
}
```
`App` is constructed once by `Run` and passed to `server.NewServer`. Nothing re-initialises dependencies after this point. Optional fields (`Cache`, `Enqueuer`, `Firebase`, `FCMSender`, `EmailSender`, `StorageService`) are nil when their corresponding env vars are absent. `GeoLocator` is always non-nil after a successful `Run()`.

## Config struct
```go
type Config struct {
    Port                       int
    Env                        string
    DB                         postgres.DBConfig
    RedisURL                   string
    RateLimitRPS               float64
    RateLimitBurst             int
    FirebaseProjectID          string
    FirebaseServiceAccountJSON string
    SentryDSN                  string
    MailjetAPIKey              string
    MailjetSecretKey           string
    FromEmail                  string
    FromName                   string
    R2AccountID                string
    R2AccessKey                string
    R2SecretKey                string
    R2Bucket                   string
    R2PublicURL                string
    IPAPIKey                   string
}
```
`loadConfig()` reads all values from environment variables. `PORT` defaults to `8080`; `SHUTDOWN_TIMEOUT` (a Go duration) defaults to `5s` and is passed to `gracefulShutdown` in `cmd/api/main.go`. Database settings come from `postgres.ConfigFromEnv(os.Getenv)`, shared with `cmd/migrate`: `DATABASE_URL` when set, otherwise the `BLUEPRINT_DB_*` fields; `BLUEPRINT_DB_SCHEMA` defaults to `public` and `BLUEPRINT_DB_SSLMODE` to `disable` (the latter only without `DATABASE_URL`). `RateLimitBurst` is derived as `int(RPS)*5` when omitted and RPS is set. Optional fields (`RedisURL`, `FirebaseProjectID`, `FirebaseServiceAccountJSON`) default to empty string — their respective services are skipped when empty.

## Run sequence
`bootstrap.Run(ctx)` executes these steps in order:

1. Build `Config` from env vars via `loadConfig()`
2. Validate required fields via `validateConfig()` — fast, no I/O
3. Open `*sql.DB` via `postgres.NewPostgresDB(cfg.DB)`
4. Probe Postgres with `probeWithRetry` under a 60-second total timeout
5. Init Redis cache via `redis.New(cfg.RedisURL)` and probe it — skipped when `REDIS_URL` is empty
6. Init Asynq enqueuer via `queue.NewClient(cfg.RedisURL)` — skipped when `REDIS_URL` is empty
7. Init Firebase app via `firebase.NewApp(ctx, ...)`, then init Auth client (`firebase.NewAuthClient`) and FCM messaging client (`firebase.NewMessagingClient`) from the same app instance — all skipped when `FIREBASE_PROJECT_ID` is empty
8. Init Mailjet email sender via `email.NewMailjetSender(...)` — skipped when `MAILJET_API_KEY` or `MAILJET_SECRET_KEY` is empty; startup fails if only a partial Mailjet config is provided
9. Init R2 storage client via `r2.New(...)` — skipped when `R2_ACCOUNT_ID` is empty; startup fails if `R2_ACCOUNT_ID` is set but any other R2 var is missing
10. Init `ipgeo.Client` via `ipgeo.New(cache, cfg.IPAPIKey)` — always runs, never conditional; `cache` is nil when Redis is unavailable, which disables caching for geolocation
11. Return `*App` on success; return a non-nil error on any failure

```go
ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
app, err := bootstrap.Run(ctx)
stop()
if err != nil {
    fmt.Fprintf(os.Stderr, "startup failed: %v\n", err)
    os.Exit(1)
}
```
The signal-aware context means Ctrl-C during startup cancels probes immediately rather than waiting for timeouts to expire.

## Config validation
`validateConfig` checks the database settings before attempting a connection. With `DATABASE_URL` set, it must parse as a `postgres://` or `postgresql://` URL with a host (the error never echoes the URL, which carries the password). Otherwise all five `BLUEPRINT_DB_*` connection fields must be non-empty:

```go
if cfg.DB.URL != "" {
	// must parse, use the postgres/postgresql scheme, and name a host
} else {
	requireNonEmpty("BLUEPRINT_DB_HOST", cfg.DB.Host)
	requireNonEmpty("BLUEPRINT_DB_PORT", cfg.DB.Port)
	requireNonEmpty("BLUEPRINT_DB_DATABASE", cfg.DB.Database)
	requireNonEmpty("BLUEPRINT_DB_USERNAME", cfg.DB.Username)
	requireNonEmpty("BLUEPRINT_DB_PASSWORD", cfg.DB.Password)
}
```

Failures are collected and returned as `*ConfigError` — all issues reported at once, not just the first.

## Service probing
The `Pinger` interface is satisfied by `*sql.DB` natively:

```go
type Pinger interface {
    PingContext(ctx context.Context) error
}
```

`probeWithRetry` attempts up to 5 pings. Between failures it sleeps for a full-jitter exponential backoff: random duration in `[0, min(16s, 500ms × 2^attempt)]`. Each attempt has a 15-second deadline (sized to accommodate Neon cold starts). The total probe budget is 60 seconds.

Log output during probing:
```
bootstrap: probing service  service=postgres  attempt=1  max_attempts=5
bootstrap: service not ready  service=postgres  attempt=1  error=...
bootstrap: waiting before retry  service=postgres  attempt=2  delay=347ms
bootstrap: service ready  service=postgres  attempts=2
```

## Adding a new dependency
1. Add an initialisation function `initFoo(cfg Config, log *slog.Logger) *FooClient` — return nil when the dependency is optional and not configured.
2. Add the field to `App`.
3. If the dependency supports `PingContext`, add it to the probes slice in a `probeAll`-style helper; otherwise just initialise and nil-check.
4. Pass the field through in `server.NewServer(app)`.
