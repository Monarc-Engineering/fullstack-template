package handlers

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"backend/internal/transport/middleware"
	"backend/internal/usecase"
)

// tokenVerifier accepts the bearer tokens in its map.
type tokenVerifier map[string]*usecase.FirebaseToken

func (v tokenVerifier) VerifyIDToken(_ context.Context, token string) (*usecase.FirebaseToken, error) {
	if t, ok := v[token]; ok {
		return t, nil
	}
	return nil, errors.New("invalid")
}

func (v tokenVerifier) VerifySessionCookie(context.Context, string) (*usecase.FirebaseToken, error) {
	return nil, errors.New("invalid")
}

func TestAdminMe(t *testing.T) {
	h := &Handler{verifier: tokenVerifier{
		"admin": {UID: "a1", Email: "ops@example.com", EmailVerified: true},
		"user":  {UID: "u1", Email: "someone@example.com", EmailVerified: true},
	}}
	h.WithAdminEmails([]string{"ops@example.com"})
	r := h.RegisterRoutes(0, 0, middleware.SentryOptions{}, []string{"http://localhost:3000"})

	for token, want := range map[string]int{"admin": http.StatusOK, "user": http.StatusForbidden, "": http.StatusUnauthorized} {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/me", nil)
		if token != "" {
			req.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != want {
			t.Errorf("token %q: status = %d, want %d", token, w.Code, want)
		}
	}
}
