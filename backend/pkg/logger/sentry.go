package logger

import (
	"context"
	"log/slog"

	sentry "github.com/getsentry/sentry-go"
	sentryslog "github.com/getsentry/sentry-go/slog"
)

// sentryLevels are the levels also sent to Sentry as logs. Info is left out:
// the request logger writes one Info line per request.
var sentryLevels = []slog.Level{slog.LevelWarn, slog.LevelError, sentryslog.LevelFatal}

// WithSentry returns a logger that writes everything l does and also sends
// warnings and errors to Sentry as logs, linked to the request's trace when
// the context carries one. The client IP ("ip") is not sent.
//
// When Sentry isn't running it returns l unchanged. Call it after Sentry
// starts: the Sentry handler binds to the client that exists when it is made.
func WithSentry(l *slog.Logger) *slog.Logger {
	if !sentry.CurrentHub().Client().IsEnabled() {
		return l
	}
	toSentry := sentryslog.Option{
		LogLevel: sentryLevels,
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == "ip" {
				return slog.Attr{}
			}
			return a
		},
	}.NewSentryHandler(context.Background())
	return slog.New(slog.NewMultiHandler(l.Handler(), toSentry))
}
