package middleware_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"

	"backend/internal/domain"
	"backend/internal/infrastructure/ipgeo"
	"backend/internal/transport/middleware"
	"backend/internal/usecase"
)

// mockGeoLocator is a test double implementing usecase.GeoLocator.
type mockGeoLocator struct {
	geo *domain.GeoLocation
	err error
}

func (m *mockGeoLocator) Lookup(_ context.Context, _ string) (*domain.GeoLocation, error) {
	return m.geo, m.err
}

// Compile-time check.
var _ usecase.GeoLocator = (*mockGeoLocator)(nil)

func TestGeoFromRequest_AttachesGeoOnSuccess(t *testing.T) {
	gin.SetMode(gin.TestMode)

	want := &domain.GeoLocation{
		IP:          "1.2.3.4",
		CountryCode: "US",
		CountryName: "United States",
		City:        "Mountain View",
	}
	locator := &mockGeoLocator{geo: want}

	var captured *domain.GeoLocation
	r := gin.New()
	r.Use(middleware.GeoFromRequest(locator))
	r.GET("/", func(c *gin.Context) {
		val, exists := c.Get(middleware.GeoLocationKey)
		if !exists {
			t.Error("geo_location key not set in context")
			c.Status(http.StatusInternalServerError)
			return
		}
		geo, ok := val.(*domain.GeoLocation)
		if !ok {
			t.Errorf("geo_location wrong type: %T", val)
			c.Status(http.StatusInternalServerError)
			return
		}
		captured = geo
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest("GET", "/", nil)
	req.RemoteAddr = "1.2.3.4:1234"
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
	if captured == nil || captured.CountryCode != want.CountryCode {
		t.Errorf("captured geo mismatch: got %+v, want %+v", captured, want)
	}
}

func TestGeoFromRequest_SkipsOnError(t *testing.T) {
	gin.SetMode(gin.TestMode)

	locator := &mockGeoLocator{err: errors.New("rate limited")}

	reached := false
	r := gin.New()
	r.Use(middleware.GeoFromRequest(locator))
	r.GET("/", func(c *gin.Context) {
		reached = true
		_, exists := c.Get(middleware.GeoLocationKey)
		if exists {
			t.Error("geo_location key should not be set on error")
		}
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest("GET", "/", nil)
	req.RemoteAddr = "1.2.3.4:1234"
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if !reached {
		t.Error("handler was not reached — middleware aborted the request")
	}
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
}

func TestGeoFromRequest_PrivateIPSkipped(t *testing.T) {
	gin.SetMode(gin.TestMode)

	locator := &mockGeoLocator{err: ipgeo.ErrPrivateIP}

	reached := false
	r := gin.New()
	r.Use(middleware.GeoFromRequest(locator))
	r.GET("/", func(c *gin.Context) {
		reached = true
		_, exists := c.Get(middleware.GeoLocationKey)
		if exists {
			t.Error("geo_location key should not be set for private IP")
		}
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest("GET", "/", nil)
	req.RemoteAddr = "127.0.0.1:5678"
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if !reached {
		t.Error("handler was not reached — middleware aborted the request")
	}
}

// recordingLocator remembers which IP it was asked to look up.
type recordingLocator struct{ ip string }

func (l *recordingLocator) Lookup(_ context.Context, ip string) (*domain.GeoLocation, error) {
	l.ip = ip
	return &domain.GeoLocation{IP: ip}, nil
}

// lookedUpIP sends one request through GeoFromRequest on a router that trusts
// the private-network proxies, as RegisterRoutes does by default, and returns
// the IP the middleware geolocated.
func lookedUpIP(t *testing.T, remoteAddr string, headers map[string]string) string {
	t.Helper()
	gin.SetMode(gin.TestMode)
	locator := &recordingLocator{}
	r := gin.New()
	if err := r.SetTrustedProxies(middleware.PrivateNetworks); err != nil {
		t.Fatal(err)
	}
	r.Use(middleware.GeoFromRequest(locator))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	req := httptest.NewRequest("GET", "/", nil)
	req.RemoteAddr = remoteAddr
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	r.ServeHTTP(httptest.NewRecorder(), req)
	return locator.ip
}

func TestGeoFromRequest_ClientBehindTrustedProxy(t *testing.T) {
	got := lookedUpIP(t, "10.0.0.1:9999", map[string]string{"X-Forwarded-For": "1.2.3.4"})
	if got != "1.2.3.4" {
		t.Errorf("looked up %q, want 1.2.3.4", got)
	}
}

func TestGeoFromRequest_IgnoresClientSuppliedForwardedFor(t *testing.T) {
	// The client sent "X-Forwarded-For: 6.6.6.6"; the proxy appended the real
	// address. The leftmost entry is the client's claim, not its address.
	got := lookedUpIP(t, "10.0.0.1:9999", map[string]string{"X-Forwarded-For": "6.6.6.6, 1.2.3.4"})
	if got != "1.2.3.4" {
		t.Errorf("looked up %q, want 1.2.3.4 (the address the proxy saw)", got)
	}
}

func TestGeoFromRequest_XRealIPFromTrustedProxy(t *testing.T) {
	got := lookedUpIP(t, "10.0.0.1:9999", map[string]string{"X-Real-IP": "5.6.7.8"})
	if got != "5.6.7.8" {
		t.Errorf("looked up %q, want 5.6.7.8", got)
	}
}

func TestGeoFromRequest_RemoteAddrWithoutProxy(t *testing.T) {
	got := lookedUpIP(t, "9.10.11.12:4567", nil)
	if got != "9.10.11.12" {
		t.Errorf("looked up %q, want 9.10.11.12", got)
	}
}

func TestGeoFromRequest_ForwardedForIgnoredFromPublicPeer(t *testing.T) {
	got := lookedUpIP(t, "5.6.7.8:1234", map[string]string{"X-Forwarded-For": "1.2.3.4"})
	if got != "5.6.7.8" {
		t.Errorf("looked up %q, want the peer 5.6.7.8 (X-Forwarded-For should be ignored)", got)
	}
}
