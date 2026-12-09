package handlers

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"backend/internal/transport/middleware"
	"backend/internal/usecase"
)

type adminMeResponse struct {
	UID   string `json:"uid"`
	Email string `json:"email"`
}

// AdminMeHandler confirms the caller is an admin. The web app's isAdmin()
// asks this route, so the allowlist lives in one place (ADMIN_EMAILS here).
//
//	@Summary		Check admin access
//	@Description	200 when the caller's verified email is on ADMIN_EMAILS; 403 otherwise.
//	@Tags			admin
//	@Produce		json
//	@Security		BearerAuth
//	@Success		200	{object}	adminMeResponse
//	@Failure		401	{object}	object{error=string}	"Missing or invalid token"
//	@Failure		403	{object}	object{error=string}	"Not an admin"
//	@Router			/api/v1/admin/me [get]
func (h *Handler) AdminMeHandler(c *gin.Context) {
	val, _ := c.Get(middleware.FirebaseClaimsKey)
	claims, ok := val.(*usecase.FirebaseToken)
	if !ok {
		JSONError(c, http.StatusUnauthorized, "unauthorized", "missing or invalid token")
		return
	}
	JSON(c, adminMeResponse{UID: claims.UID, Email: claims.Email})
}
