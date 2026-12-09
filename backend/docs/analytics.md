---
topic: analytics
last_verified: 2026-12-10
sources:
  - internal/usecase/analytics.go
  - internal/infrastructure/analytics/posthog.go
  - internal/bootstrap/bootstrap.go
  - internal/transport/handlers/handler.go
  - internal/transport/handlers/me_handler.go
  - cmd/api/main.go
---

# Product analytics (PostHog)

Server-side **product events** only. Errors, traces and logs go to Sentry (see [observability](observability.md)); the web app's analytics are in `web/docs/analytics.md`.

## Turning it on

| Variable | Example | Notes |
|---|---|---|
| `POSTHOG_PROJECT_TOKEN` | `phc_...` | Public project token. Unset → `usecase.NoAnalytics`, every event discarded |
| `POSTHOG_HOST` | `https://eu.i.posthog.com` | Required when the token is set — it picks the data region, so it is never guessed |

## Layers

| Layer | Type |
|---|---|
| `usecase` | `Analytics` interface — `Capture(distinctID, event string, props map[string]any)`; `NoAnalytics{}` discards |
| `infrastructure/analytics` | `PostHog` — wraps `posthog-go`, GeoIP off, batches on a background goroutine |
| `bootstrap` | `App.Analytics` — `PostHog` when configured, else `NoAnalytics{}` |
| `transport/handlers` | `Handler.WithAnalytics(a)`; handlers call `h.events()`, which is never nil |
| `cmd/api` | Closes the client on shutdown so queued events are sent |

## Capturing an event

```go
// Joined to the person the web app identified (the Firebase UID):
h.events().Capture(claims.UID, "project_created", map[string]any{"template": "blank"})

// Anonymous: sent under analytics.ServerDistinctID with no person profile.
h.events().Capture("", "account_deleted", nil)
```

Use an empty `distinctID` whenever tying the event to a person would be wrong. The template's built-in events:

| Event | From | Distinct ID |
|---|---|---|
| `signed_up` | `POST /api/v1/me`, when it creates the record; `provider` is Firebase's sign-in provider | the user's Firebase UID |
| `account_deleted` | `DELETE /api/v1/me` | anonymous — the account no longer exists | Never put names, email addresses or other personal data in `props`. `Capture` never fails the request: an enqueue error is logged as a warning.

## Testing

Handler tests pass a recording `usecase.Analytics` through `WithAnalytics` (see `me_handler_test.go`). `posthog_test.go` drives the adapter with a fake `posthog.Client` — no network.
