package middleware_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"backend/internal/transport/middleware"
	"backend/internal/usecase"
)

type mockVerifier struct {
	token *usecase.FirebaseToken
	err   error
	// sessions maps session-cookie values to their user; nil rejects all.
	sessions map[string]*usecase.FirebaseToken
}

func (m *mockVerifier) VerifyIDToken(_ context.Context, _ string) (*usecase.FirebaseToken, error) {
	return m.token, m.err
}

func (m *mockVerifier) VerifySessionCookie(_ context.Context, cookie string) (*usecase.FirebaseToken, error) {
	if tok, ok := m.sessions[cookie]; ok {
		return tok, nil
	}
	return nil, errors.New("not a session cookie")
}

func TestFirebaseAuth_MissingHeader(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(middleware.FirebaseAuth(&mockVerifier{}))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", "/", nil))

	if w.Code != http.StatusUnauthorized {
		t.Errorf("expected 401, got %d", w.Code)
	}
	// Error body must use the nested envelope: {"error":{"code":"...","message":"..."}}
	// so the mobile client's ApiErrorResponse can deserialise it.
	body := w.Body.String()
	if !strings.Contains(body, `"code"`) {
		t.Errorf("expected nested error envelope with 'code' key, got: %s", body)
	}
}

func TestFirebaseAuth_NonBearerHeader(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(middleware.FirebaseAuth(&mockVerifier{}))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("Authorization", "Basic dXNlcjpwYXNz")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Errorf("expected 401, got %d", w.Code)
	}
}

func TestFirebaseAuth_InvalidToken(t *testing.T) {
	gin.SetMode(gin.TestMode)
	mv := &mockVerifier{err: errors.New("token expired")}
	r := gin.New()
	r.Use(middleware.FirebaseAuth(mv))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("Authorization", "Bearer badtoken")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Errorf("expected 401, got %d", w.Code)
	}
}

func TestFirebaseAuth_ValidToken(t *testing.T) {
	gin.SetMode(gin.TestMode)
	want := &usecase.FirebaseToken{UID: "uid123", Email: "test@example.com"}
	mv := &mockVerifier{token: want}

	var capturedClaims *usecase.FirebaseToken
	r := gin.New()
	r.Use(middleware.FirebaseAuth(mv))
	r.GET("/", func(c *gin.Context) {
		val, exists := c.Get(middleware.FirebaseClaimsKey)
		if !exists {
			t.Error("firebase_claims not set in context")
			c.Status(http.StatusInternalServerError)
			return
		}
		tok, ok := val.(*usecase.FirebaseToken)
		if !ok {
			t.Errorf("claims wrong type: %T", val)
			c.Status(http.StatusInternalServerError)
			return
		}
		capturedClaims = tok
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("Authorization", "Bearer validtoken")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
	if capturedClaims == nil || capturedClaims.UID != want.UID || capturedClaims.Email != want.Email {
		t.Errorf("claims mismatch: got %+v", capturedClaims)
	}
}

// The web app's server forwards the user's Firebase session cookie (not an ID
// token) as the bearer token. It must authenticate the same way.
func TestFirebaseAuth_SessionCookie(t *testing.T) {
	gin.SetMode(gin.TestMode)
	user := &usecase.FirebaseToken{UID: "uid-from-session"}
	v := &mockVerifier{err: errors.New("not an id token"), sessions: map[string]*usecase.FirebaseToken{"session-cookie": user}}

	var got *usecase.FirebaseToken
	r := gin.New()
	r.Use(middleware.FirebaseAuth(v))
	r.GET("/", func(c *gin.Context) {
		val, _ := c.Get(middleware.FirebaseClaimsKey)
		got, _ = val.(*usecase.FirebaseToken)
		c.Status(http.StatusOK)
	})

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer session-cookie")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200 for a valid session cookie, got %d", w.Code)
	}
	if got == nil || got.UID != "uid-from-session" {
		t.Errorf("claims = %+v, want the session's user", got)
	}
}

func TestFirebaseAuth_NeitherTokenNorSession(t *testing.T) {
	gin.SetMode(gin.TestMode)
	v := &mockVerifier{err: errors.New("not an id token"), sessions: map[string]*usecase.FirebaseToken{"other": {UID: "x"}}}
	r := gin.New()
	r.Use(middleware.FirebaseAuth(v))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Authorization", "Bearer forged")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", w.Code)
	}
}
