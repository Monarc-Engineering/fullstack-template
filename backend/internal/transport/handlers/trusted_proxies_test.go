package handlers

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"backend/internal/transport/middleware"
)

// sendTwice makes two requests to / from remoteAddr, each claiming a different
// client in X-Forwarded-For, through a router limited to one request per IP.
// It returns the second response's status: 200 means the forwarded IPs were
// believed (two clients), 429 means they were ignored (one client).
func sendTwice(t *testing.T, h *Handler, remoteAddr string) int {
	t.Helper()
	router := h.RegisterRoutes(1, 1, middleware.SentryOptions{}, []string{"http://localhost:3000"})
	var code int
	for _, client := range []string{"198.51.100.1", "198.51.100.2"} {
		req := httptest.NewRequest(http.MethodGet, "/", nil)
		req.RemoteAddr = remoteAddr + ":4321"
		req.Header.Set("X-Forwarded-For", client)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		code = w.Code
	}
	return code
}

func TestTrustedProxies_DefaultIgnoresForwardedForFromPublicPeer(t *testing.T) {
	// A client connecting directly must not pick its own rate-limit bucket.
	if code := sendTwice(t, &Handler{}, "203.0.113.9"); code != http.StatusTooManyRequests {
		t.Errorf("got %d, want 429: X-Forwarded-For from a public peer was trusted", code)
	}
}

func TestTrustedProxies_DefaultTrustsPrivateNetworkProxy(t *testing.T) {
	// Platform load balancers reach the app from private addresses.
	if code := sendTwice(t, &Handler{}, "10.1.2.3"); code != http.StatusOK {
		t.Errorf("got %d, want 200: X-Forwarded-For from a private proxy was ignored", code)
	}
}

func TestTrustedProxies_ExplicitList(t *testing.T) {
	h := (&Handler{}).WithTrustedProxies([]string{"203.0.113.0/24"})
	if code := sendTwice(t, h, "203.0.113.9"); code != http.StatusOK {
		t.Errorf("got %d, want 200: listed proxy was not trusted", code)
	}
	if code := sendTwice(t, h, "10.1.2.3"); code != http.StatusTooManyRequests {
		t.Errorf("got %d, want 429: an explicit list should replace the private-network default", code)
	}
}

func TestTrustedProxies_EmptyListTrustsNone(t *testing.T) {
	h := (&Handler{}).WithTrustedProxies([]string{})
	if code := sendTwice(t, h, "10.1.2.3"); code != http.StatusTooManyRequests {
		t.Errorf("got %d, want 429: an empty list should trust no proxy", code)
	}
}
