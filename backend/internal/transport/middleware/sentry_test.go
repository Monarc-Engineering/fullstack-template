package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	sentry "github.com/getsentry/sentry-go"
	"github.com/gin-gonic/gin"

	"backend/internal/transport/middleware"
)

func TestSentryMiddleware_NoDSN_IsNoOp(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(middleware.SentryMiddleware(middleware.SentryOptions{}))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/", nil))

	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
}

func TestTracesSampleRate(t *testing.T) {
	for env, want := range map[string]float64{"": 1.0, "local": 1.0, "staging": 0.1, "production": 0.1} {
		if got := middleware.TracesSampleRate(env); got != want {
			t.Errorf("TracesSampleRate(%q) = %v, want %v", env, got, want)
		}
	}
}

func TestSentryClientOptions(t *testing.T) {
	got := middleware.SentryClientOptions(middleware.SentryOptions{DSN: "https://key@o0.ingest.sentry.io/0", Environment: "production", TracesSampleRate: 0.1})
	if got.Environment != "production" || got.TracesSampleRate != 0.1 || !got.EnableTracing {
		t.Errorf("environment/tracing not carried over: %+v", got)
	}
	// Plain-string panics carry no stack trace unless this is on.
	if !got.AttachStacktrace {
		t.Error("AttachStacktrace should be on")
	}
	// Personal data (client IPs, cookies, user) stays out of Sentry.
	if got.SendDefaultPII {
		t.Error("SendDefaultPII must stay off")
	}
	var _ sentry.ClientOptions = got
}
