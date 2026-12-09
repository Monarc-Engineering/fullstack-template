package middleware

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"backend/internal/usecase"
)

// RequireAdmin admits only signed-in users whose email is verified and on the
// allowlist (ActionChallenge's approach, replacing a shared admin password:
// actions trace to a person, and access is granted or removed per email).
// Register it after FirebaseAuth. An unverified email is refused even when
// listed, since anyone can sign up claiming an address. 401 without claims,
// 403 for everyone else; an empty allowlist admits nobody.
func RequireAdmin(emails []string) gin.HandlerFunc {
	allow := map[string]struct{}{}
	for _, e := range emails {
		if e = strings.ToLower(strings.TrimSpace(e)); e != "" {
			allow[e] = struct{}{}
		}
	}
	return func(c *gin.Context) {
		val, exists := c.Get(FirebaseClaimsKey)
		claims, ok := val.(*usecase.FirebaseToken)
		if !exists || !ok || claims == nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": gin.H{"code": "UNAUTHORIZED", "message": "missing or invalid token"}})
			return
		}
		_, listed := allow[strings.ToLower(strings.TrimSpace(claims.Email))]
		if !claims.EmailVerified || !listed || claims.Email == "" {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": gin.H{"code": "NOT_ADMIN", "message": "this account does not have admin access"}})
			return
		}
		c.Next()
	}
}
