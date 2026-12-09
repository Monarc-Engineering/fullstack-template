package middleware_test

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"

	"backend/internal/transport/middleware"
	"backend/internal/usecase"
)

func adminRouter(allow []string, claims *usecase.FirebaseToken) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) {
		if claims != nil {
			c.Set(middleware.FirebaseClaimsKey, claims)
		}
		c.Next()
	})
	r.Use(middleware.RequireAdmin(allow))
	r.GET("/", func(c *gin.Context) { c.Status(http.StatusOK) })
	return r
}

func status(r *gin.Engine) int {
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/", nil))
	return w.Code
}

func TestRequireAdmin(t *testing.T) {
	allow := []string{" Ops@Example.com ", "", "lead@example.com"}
	tests := []struct {
		name   string
		claims *usecase.FirebaseToken
		want   int
	}{
		{"verified and listed", &usecase.FirebaseToken{Email: "ops@example.com", EmailVerified: true}, http.StatusOK},
		{"listed, matched without regard to case", &usecase.FirebaseToken{Email: "LEAD@Example.com", EmailVerified: true}, http.StatusOK},
		{"listed but unverified: anyone can sign up claiming an address", &usecase.FirebaseToken{Email: "ops@example.com"}, http.StatusForbidden},
		{"verified but not listed", &usecase.FirebaseToken{Email: "someone@example.com", EmailVerified: true}, http.StatusForbidden},
		{"no email", &usecase.FirebaseToken{EmailVerified: true}, http.StatusForbidden},
		{"not signed in", nil, http.StatusUnauthorized},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := status(adminRouter(allow, tc.claims)); got != tc.want {
				t.Errorf("status = %d, want %d", got, tc.want)
			}
		})
	}
}

func TestRequireAdmin_EmptyAllowlistAdmitsNobody(t *testing.T) {
	claims := &usecase.FirebaseToken{Email: "ops@example.com", EmailVerified: true}
	if got := status(adminRouter(nil, claims)); got != http.StatusForbidden {
		t.Errorf("status = %d, want 403", got)
	}
}
