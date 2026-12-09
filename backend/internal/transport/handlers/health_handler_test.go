package handlers

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"backend/internal/domain"
	"backend/internal/transport/middleware"
)

func init() {
	gin.SetMode(gin.TestMode)
}

// mockHealthUC is a local test double implementing usecase.HealthUseCase.
type mockHealthUC struct {
	stats domain.HealthStats
	err   error
}

func (m *mockHealthUC) GetHealth(_ context.Context) (domain.HealthStats, error) {
	return m.stats, m.err
}

func TestHealthHandler_Success(t *testing.T) {
	want := domain.HealthStats{
		Status:  "up",
		Message: "It's healthy",
	}
	h := NewHandler(&mockHealthUC{stats: want}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)

	r := gin.New()
	r.GET("/health", h.HealthHandler)

	req, err := http.NewRequest(http.MethodGet, "/health", nil)
	if err != nil {
		t.Fatal(err)
	}

	rr := httptest.NewRecorder()
	r.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Errorf("expected status 200, got %d", rr.Code)
	}
}

func TestHealthHandler_ServiceUnavailable(t *testing.T) {
	h := NewHandler(&mockHealthUC{err: errors.New("connection refused")}, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)

	r := gin.New()
	r.GET("/health", h.HealthHandler)

	req, err := http.NewRequest(http.MethodGet, "/health", nil)
	if err != nil {
		t.Fatal(err)
	}

	rr := httptest.NewRecorder()
	r.ServeHTTP(rr, req)

	if rr.Code != http.StatusServiceUnavailable {
		t.Errorf("expected status 503, got %d", rr.Code)
	}
}

// /livez answers whether the process is up, never whether its dependencies
// are: a platform that restarts on failed liveness checks must not restart
// every instance during a short database outage.
func TestLivez_IsUpEvenWhenTheDatabaseIsDown(t *testing.T) {
	h := &Handler{healthUC: &mockHealthUC{err: errors.New("database down")}}
	r := h.RegisterRoutes(0, 0, middleware.SentryOptions{}, []string{"http://localhost:3000"})

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/livez", nil))
	if w.Code != http.StatusOK {
		t.Fatalf("/livez = %d, want 200", w.Code)
	}
	if !strings.Contains(w.Body.String(), `"status":"alive"`) {
		t.Errorf("body = %s", w.Body.String())
	}

	w = httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/health", nil))
	if w.Code != http.StatusServiceUnavailable {
		t.Errorf("/health = %d, want 503 (readiness still reports the database)", w.Code)
	}
}
