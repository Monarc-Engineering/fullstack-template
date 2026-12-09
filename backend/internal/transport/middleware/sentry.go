package middleware

import (
	"log/slog"
	"net/http"

	sentry "github.com/getsentry/sentry-go"
	sentrygin "github.com/getsentry/sentry-go/gin"
	"github.com/gin-gonic/gin"
)

// SentryOptions configures the Sentry SDK and its Gin middleware.
//
// Release is deliberately absent: sentry-go fills ClientOptions.Release from
// the SENTRY_RELEASE environment variable (then the build's VCS info) when it
// is left empty. The production image bakes SENTRY_RELEASE in at build time.
type SentryOptions struct {
	// DSN enables Sentry; empty disables it.
	DSN string
	// Environment tags every event and transaction (the app's ENV value).
	// When empty the SDK falls back to SENTRY_ENVIRONMENT.
	Environment string
	// TracesSampleRate is the fraction of requests traced, in [0, 1].
	// See TracesSampleRate(env) for the value the server uses.
	TracesSampleRate float64
	// Transport overrides the SDK's HTTP transport. Leave nil in production;
	// tests set an in-memory transport to record events.
	Transport sentry.Transport
}

// TracesSampleRate returns the trace sample rate for an environment: every
// request locally, 10% in staging and production.
func TracesSampleRate(env string) float64 {
	switch env {
	case "staging", "production":
		return 0.1
	default:
		return 1.0
	}
}

// SentryClientOptions maps SentryOptions onto the SDK's client options, with
// performance tracing on, stack traces on every event, and no personal data
// (client IPs, cookies, user) attached.
func SentryClientOptions(opts SentryOptions) sentry.ClientOptions {
	return sentry.ClientOptions{
		Dsn:              opts.DSN,
		Environment:      opts.Environment,
		EnableTracing:    true,
		TracesSampleRate: opts.TracesSampleRate,
		// A panic with a plain string is reported as a message, which carries
		// no stack trace unless this is on.
		AttachStacktrace: true,
		SendDefaultPII:   false,
		Transport:        opts.Transport,
	}
}

// SentryMiddleware initialises the Sentry SDK and returns a Gin middleware that
// reports panics and traces requests. It re-panics after reporting, so it must
// be registered inside (after) gin.Recovery, which then writes the 500.
//
// When opts.DSN is empty it returns a no-op handler so the app works without
// Sentry configured. When sentry.Init fails (e.g. malformed DSN), the error is
// logged and the middleware degrades to a no-op rather than preventing startup.
func SentryMiddleware(opts SentryOptions) gin.HandlerFunc {
	if opts.DSN == "" {
		return func(c *gin.Context) { c.Next() }
	}
	if err := sentry.Init(SentryClientOptions(opts)); err != nil {
		slog.Default().Warn("sentry: init failed, continuing without error tracking", "error", err)
		return func(c *gin.Context) { c.Next() }
	}
	return sentrygin.New(sentrygin.Options{Repanic: true})
}

// PanicStatus marks a response that hasn't been written as 500 when a handler
// panics, then re-panics. Register it right after SentryMiddleware: Sentry
// finishes the request's transaction while the panic passes through, before
// gin.Recovery writes the 500, and would otherwise record Gin's default 200.
func PanicStatus() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if r := recover(); r != nil {
				if !c.Writer.Written() {
					c.Status(http.StatusInternalServerError)
				}
				panic(r)
			}
		}()
		c.Next()
	}
}
