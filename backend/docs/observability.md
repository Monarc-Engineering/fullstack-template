---
topic: observability
last_verified: 2026-12-10
sources:
  - internal/transport/middleware/sentry.go
  - internal/transport/handlers/routes.go
  - internal/transport/handlers/sentry_routes_test.go
  - internal/server/server.go
  - internal/bootstrap/bootstrap.go
  - cmd/api/main.go
  - pkg/logger/sentry.go
---

# Observability

## Sentry SDK

| Package | Version |
|---|---|
| `github.com/getsentry/sentry-go` | v0.50.0 |
| `github.com/getsentry/sentry-go/gin` | v0.50.0 |
| `github.com/getsentry/sentry-go/slog` | v0.50.0 |

## What is reported

With `SENTRY_DSN` set:
- **Handler panics**, as error events with a stack trace that reaches the code that panicked.
- **Request traces** (transactions named `GET /health` etc.): every request locally, 10% in `staging` and `production` (`TracesSampleRate(env)`). A request that panics is recorded with status `internal_error`, not Gin's default 200.
- Every event carries `environment` (the app's `ENV`) and `release` (`SENTRY_RELEASE`).
- **Traces that start in the browser**: the web app sends `sentry-trace` and `baggage` with its API calls (`tracePropagationTargets`), and `sentrygin` continues that trace, so a page and the API calls it makes show as one trace. The CORS policy in `RegisterRoutes` allows both headers.
- **Warnings and errors logged with `slog`**, as Sentry Logs linked to the request's trace (see [Logs](#logs)).
- **No personal data**: `SendDefaultPII` stays off, so client IPs, cookies and request bodies are not attached.

## Middleware

`internal/transport/middleware/sentry.go`:

```go
type SentryOptions struct {
    DSN              string           // empty disables Sentry
    Environment      string           // the app's ENV
    TracesSampleRate float64          // TracesSampleRate(env)
    Transport        sentry.Transport // tests only: an in-memory transport
}

func TracesSampleRate(env string) float64             // 1.0 locally, 0.1 in staging/production
func SentryClientOptions(SentryOptions) sentry.ClientOptions
func SentryMiddleware(SentryOptions) gin.HandlerFunc  // sentrygin with Repanic: true
func PanicStatus() gin.HandlerFunc                     // marks an unwritten response 500, re-panics
```

- An empty DSN returns a no-op handler. A DSN that `sentry.Init` rejects logs a warning and also degrades to a no-op — Sentry never stops startup.
- `Release` is left empty so the SDK reads `SENTRY_RELEASE` (then the binary's VCS info). The production image bakes `SENTRY_RELEASE` in at build time.

## Registration order — why it matters

A middleware registered later runs *inside* the earlier ones. `gin.Recovery` must wrap Sentry; if Sentry wrapped Recovery, Recovery would swallow every panic before Sentry saw it (this was a bug in earlier versions of the template — nothing was ever reported).

```go
r.Use(middleware.RequestID())
r.Use(gin.Recovery(), middleware.Logger())       // outermost: writes the 500
r.Use(middleware.SentryMiddleware(sentryOpts))  // reports the panic, re-panics
r.Use(middleware.PanicStatus())                 // sets 500 before Sentry closes the transaction
```

`internal/transport/handlers/sentry_routes_test.go` drives a panicking `/health` through the real `RegisterRoutes` chain with an in-memory transport and asserts the error event, its stack trace and the transaction's 500 status. Reordering the middleware fails it.

## Wiring

`server.NewServer` builds the options from config and passes them to `RegisterRoutes`:

```go
sentryOpts := middleware.SentryOptions{
    DSN:              app.Config.SentryDSN,
    Environment:      app.Config.Env,
    TracesSampleRate: middleware.TracesSampleRate(app.Config.Env),
}
```

On shutdown, `cmd/api/main.go` flushes buffered events for up to 2 s, so an error just before a deploy is not lost.

## Logs

`pkg/logger.WithSentry(l)` returns a logger that writes everything `l` does and also sends `Warn` and `Error` records to Sentry as structured logs. `Info` stays local — the request logger writes one `Info` line per request. The `ip` attribute is dropped before anything reaches Sentry.

`server.NewServer` installs it as the default logger right after `RegisterRoutes` starts the SDK (the Sentry handler binds to the client that exists when it is made). With Sentry off, `WithSentry` returns the logger unchanged.

## Environment variables

| Variable | Required | Default |
|---|---|---|
| `SENTRY_DSN` | No | `""` (Sentry disabled) |
| `SENTRY_RELEASE` | No | Baked into the production image (the git commit); otherwise the binary's VCS revision |
| `ENV` | — | Used as Sentry's `environment` and to pick the trace sample rate |

**Local development** — add to `backend/.env`:
```dotenv
SENTRY_DSN=https://<key>@o<org>.ingest.sentry.io/<project>
```

**Production** — set `SENTRY_DSN` in the platform's environment. Leave it empty (or omit it) to run without Sentry; the app starts and serves normally either way.
