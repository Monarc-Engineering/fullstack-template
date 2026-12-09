package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"backend/internal/transport/middleware"
)

// The web app's Sentry SDK adds sentry-trace and baggage to its API calls so
// the browser's trace continues into the API. A preflight that rejects them
// would block every cross-origin call.
func TestCORS_PreflightAllowsTracingHeaders(t *testing.T) {
	r := (&Handler{}).RegisterRoutes(0, 0, middleware.SentryOptions{}, []string{"http://localhost:3000"})

	req := httptest.NewRequest(http.MethodOptions, "/api/v1/me", nil)
	req.Header.Set("Origin", "http://localhost:3000")
	req.Header.Set("Access-Control-Request-Method", http.MethodGet)
	req.Header.Set("Access-Control-Request-Headers", "authorization,sentry-trace,baggage")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusNoContent && w.Code != http.StatusOK {
		t.Fatalf("preflight status = %d, want 204/200", w.Code)
	}
	allowed := strings.ToLower(w.Header().Get("Access-Control-Allow-Headers"))
	for _, h := range []string{"authorization", "sentry-trace", "baggage"} {
		if !strings.Contains(allowed, h) {
			t.Errorf("Access-Control-Allow-Headers = %q, missing %q", allowed, h)
		}
	}
}
