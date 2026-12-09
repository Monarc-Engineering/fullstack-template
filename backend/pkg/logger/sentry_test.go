package logger_test

import (
	"bytes"
	"context"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	sentry "github.com/getsentry/sentry-go"

	"backend/pkg/logger"
)

// logRecorder is an in-memory sentry.Transport that keeps the logs the SDK
// sends. It replaces the network.
type logRecorder struct {
	mu   sync.Mutex
	logs []sentry.Log
}

func (r *logRecorder) Configure(sentry.ClientOptions)        {}
func (r *logRecorder) Flush(time.Duration) bool              { return true }
func (r *logRecorder) FlushWithContext(context.Context) bool { return true }
func (r *logRecorder) Close()                                {}
func (r *logRecorder) SendEvent(e *sentry.Event) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.logs = append(r.logs, e.Logs...)
}

func (r *logRecorder) sent() []sentry.Log {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]sentry.Log(nil), r.logs...)
}

func TestWithSentry_WithoutSentry_ReturnsTheSameLogger(t *testing.T) {
	sentry.CurrentHub().BindClient(nil)
	l := slog.New(slog.NewTextHandler(&bytes.Buffer{}, nil))
	if got := logger.WithSentry(l); got != l {
		t.Error("expected the logger back unchanged when Sentry isn't running")
	}
}

func TestWithSentry_SendsWarningsAndErrorsWithoutTheClientIP(t *testing.T) {
	t.Cleanup(func() { sentry.CurrentHub().BindClient(nil) })
	recorder := &logRecorder{}
	if err := sentry.Init(sentry.ClientOptions{Dsn: "https://key@o0.ingest.sentry.io/0", Transport: recorder}); err != nil {
		t.Fatal(err)
	}

	var local bytes.Buffer
	l := logger.WithSentry(slog.New(slog.NewTextHandler(&local, nil)))
	l.Info("request", "status", 200, "ip", "203.0.113.7")
	l.Warn("request", "status", 404, "ip", "203.0.113.7")
	l.Error("queue: worker error", "err", "boom")
	sentry.Flush(2 * time.Second)

	// Everything still reaches the local handler.
	if n := strings.Count(local.String(), "\n"); n != 3 {
		t.Errorf("local handler got %d lines, want 3:\n%s", n, local.String())
	}

	logs := recorder.sent()
	if len(logs) != 2 {
		t.Fatalf("Sentry got %d logs, want 2 (warn and error, not info)", len(logs))
	}
	if logs[0].Level != sentry.LogLevelWarn || logs[1].Level != sentry.LogLevelError {
		t.Errorf("levels = %q, %q; want warn, error", logs[0].Level, logs[1].Level)
	}
	if _, ok := logs[0].Attributes["status"]; !ok {
		t.Errorf("expected the status attribute, got %v", logs[0].Attributes)
	}
	if _, ok := logs[0].Attributes["ip"]; ok {
		t.Error("the client IP was sent to Sentry")
	}
}
