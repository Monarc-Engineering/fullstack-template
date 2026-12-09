package handlers

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	sentry "github.com/getsentry/sentry-go"

	"backend/internal/domain"
	"backend/internal/transport/middleware"
)

// sentryRecorder is an in-memory sentry.Transport that keeps every event the
// SDK hands it. It replaces the network, not the database.
type sentryRecorder struct {
	mu     sync.Mutex
	events []*sentry.Event
}

func (r *sentryRecorder) Configure(sentry.ClientOptions)        {}
func (r *sentryRecorder) Flush(time.Duration) bool              { return true }
func (r *sentryRecorder) FlushWithContext(context.Context) bool { return true }
func (r *sentryRecorder) Close()                                {}
func (r *sentryRecorder) SendEvent(e *sentry.Event) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.events = append(r.events, e)
}

func (r *sentryRecorder) byType(transactions bool) []*sentry.Event {
	r.mu.Lock()
	defer r.mu.Unlock()
	var out []*sentry.Event
	for _, e := range r.events {
		if (e.Type == "transaction") == transactions {
			out = append(out, e)
		}
	}
	return out
}

// panickingHealthUC makes GET /health panic inside the real handler.
type panickingHealthUC struct{}

func (panickingHealthUC) GetHealth(context.Context) (domain.HealthStats, error) {
	panic(errors.New("boom: health check exploded"))
}

// The middleware chain built by RegisterRoutes must let Sentry see a handler
// panic before gin.Recovery swallows it, and record the request as a 500.
func TestRegisterRoutes_HandlerPanic_IsReportedToSentry(t *testing.T) {
	t.Cleanup(func() { sentry.CurrentHub().BindClient(nil) })

	recorder := &sentryRecorder{}
	h := &Handler{healthUC: panickingHealthUC{}}
	r := h.RegisterRoutes(0, 0, middleware.SentryOptions{
		DSN:              "https://key@o0.ingest.sentry.io/0",
		Environment:      "staging",
		TracesSampleRate: 1.0,
		Transport:        recorder,
	}, []string{"http://localhost:3000"})

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/health", nil))

	if w.Code != http.StatusInternalServerError {
		t.Errorf("expected 500 from gin.Recovery, got %d", w.Code)
	}

	errs := recorder.byType(false)
	if len(errs) != 1 {
		t.Fatalf("expected 1 Sentry error event for the panic, got %d", len(errs))
	}
	ev := errs[0]
	if ev.Environment != "staging" {
		t.Errorf("Environment = %q, want %q", ev.Environment, "staging")
	}
	if len(ev.Exception) == 0 || !strings.Contains(ev.Exception[len(ev.Exception)-1].Value, "boom: health check exploded") {
		t.Errorf("expected the panic error in the event's exception, got %+v", ev.Exception)
	}
	if !stackHas(ev, "GetHealth") {
		t.Error("expected the panicking use case (GetHealth) in the event's stack trace")
	}

	txs := recorder.byType(true)
	if len(txs) != 1 {
		t.Fatalf("expected 1 Sentry transaction, got %d", len(txs))
	}
	if txs[0].Transaction != "GET /health" {
		t.Errorf("transaction name = %q, want %q", txs[0].Transaction, "GET /health")
	}
	if got := txs[0].Contexts["trace"]["status"]; got != sentry.SpanStatusInternalError {
		t.Errorf("transaction status = %v, want %v (the 500, not Gin's default 200)", got, sentry.SpanStatusInternalError)
	}
}

// stackHas reports whether any stack frame of the event (exception or thread)
// is in a function whose name contains fn.
func stackHas(ev *sentry.Event, fn string) bool {
	var traces []*sentry.Stacktrace
	for _, ex := range ev.Exception {
		traces = append(traces, ex.Stacktrace)
	}
	for _, th := range ev.Threads {
		traces = append(traces, th.Stacktrace)
	}
	for _, st := range traces {
		if st == nil {
			continue
		}
		for _, f := range st.Frames {
			if strings.Contains(f.Function, fn) {
				return true
			}
		}
	}
	return false
}
