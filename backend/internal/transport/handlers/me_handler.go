package handlers

import (
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"backend/internal/domain"
	"backend/internal/transport/middleware"
	"backend/internal/usecase"
)

type updateMeRequest struct {
	Name string `json:"name" binding:"required"`
}

// createMeRequest is optional: the name is used only when the token has none
// (Android registration, whose cached token predates the display name).
type createMeRequest struct {
	Name string `json:"name"`
}

// CreateMeHandler godoc
//
//	@Summary		Create the current user's record if missing
//	@Description	Called on sign-up and on every sign-in ("Continue with Google" can't tell them apart). Creates the user's record from the verified token when absent; an existing record is returned untouched. The body is optional.
//	@Tags			users
//	@Accept			json
//	@Produce		json
//	@Param			body	body		createMeRequest	false	"Name to use if the token has none"
//	@Success		201		{object}	UserAlias	"Created"
//	@Success		200		{object}	UserAlias	"Already existed — unchanged"
//	@Failure		400		{object}	map[string]string
//	@Failure		401		{object}	map[string]string
//	@Failure		500		{object}	map[string]string
//	@Router			/api/v1/me [post]
//	@Security		BearerAuth
func (h *Handler) CreateMeHandler(c *gin.Context) {
	raw, exists := c.Get(middleware.FirebaseClaimsKey)
	claims, ok := raw.(*usecase.FirebaseToken)
	if !exists || !ok {
		JSONError(c, http.StatusUnauthorized, "unauthorized", "missing or invalid token")
		return
	}

	var req createMeRequest
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		JSONError(c, http.StatusBadRequest, "bad_request", "invalid request body")
		return
	}
	name := strings.TrimSpace(claims.Name)
	if name == "" {
		name = strings.TrimSpace(req.Name)
	}

	user, created, err := h.userRepo.CreateIfMissing(c.Request.Context(), &domain.User{
		FirebaseUID: claims.UID,
		Name:        name,
		Email:       claims.Email,
		PhotoURL:    claims.PhotoURL,
	})
	if err != nil {
		JSONError(c, http.StatusInternalServerError, "internal_error", "failed to create user")
		return
	}
	if !created {
		JSON(c, user)
		return
	}
	h.events().Capture(claims.UID, "signed_up", map[string]any{"provider": signInProvider(claims)})
	JSONStatus(c, http.StatusCreated, user)
}

// signInProvider reads Firebase's firebase.sign_in_provider claim
// ("password", "google.com", …); "" when absent.
func signInProvider(claims *usecase.FirebaseToken) string {
	fb, _ := claims.Claims["firebase"].(map[string]any)
	provider, _ := fb["sign_in_provider"].(string)
	return provider
}

// UpdateMeHandler godoc
//
//	@Summary		Update current user profile
//	@Description	Upserts the authenticated user's profile record. Requires a valid Firebase ID token.
//	@Tags			users
//	@Accept			json
//	@Produce		json
//	@Param			body	body		updateMeRequest	true	"Profile update"
//	@Success		200		{object}	UserAlias
//	@Failure		400		{object}	map[string]string
//	@Failure		401		{object}	map[string]string
//	@Failure		500		{object}	map[string]string
//	@Router			/api/v1/me [patch]
//	@Security		BearerAuth
func (h *Handler) UpdateMeHandler(c *gin.Context) {
	var req updateMeRequest
	if !bindJSON(c, &req) {
		return
	}

	raw, exists := c.Get(middleware.FirebaseClaimsKey)
	if !exists {
		JSONError(c, http.StatusUnauthorized, "unauthorized", "missing or invalid token")
		return
	}
	claims, ok := raw.(*usecase.FirebaseToken)
	if !ok {
		JSONError(c, http.StatusUnauthorized, "unauthorized", "missing or invalid token")
		return
	}

	u := &domain.User{
		FirebaseUID: claims.UID,
		Name:        req.Name,
		Email:       claims.Email,
		PhotoURL:    claims.PhotoURL,
	}
	updated, err := h.userRepo.Upsert(c.Request.Context(), u)
	if err != nil {
		JSONError(c, http.StatusInternalServerError, "internal_error", "failed to update profile")
		return
	}
	JSON(c, updated)
}

// DeleteMeHandler godoc
//
//	@Summary		Delete current user account
//	@Description	Removes the authenticated user's profile record from the database. The Firebase account is not deleted.
//	@Tags			users
//	@Produce		json
//	@Success		204
//	@Failure		401	{object}	map[string]string
//	@Failure		500	{object}	map[string]string
//	@Router			/api/v1/me [delete]
//	@Security		BearerAuth
func (h *Handler) DeleteMeHandler(c *gin.Context) {
	raw, exists := c.Get(middleware.FirebaseClaimsKey)
	if !exists {
		JSONError(c, http.StatusUnauthorized, "unauthorized", "missing or invalid token")
		return
	}
	claims, ok := raw.(*usecase.FirebaseToken)
	if !ok {
		JSONError(c, http.StatusUnauthorized, "unauthorized", "missing or invalid token")
		return
	}

	if err := h.userRepo.DeleteByFirebaseUID(c.Request.Context(), claims.UID); err != nil {
		JSONError(c, http.StatusInternalServerError, "internal_error", "failed to delete account")
		return
	}
	// Anonymous: the account is gone, so the event must not point back at the person.
	h.events().Capture("", "account_deleted", nil)
	c.Status(http.StatusNoContent)
}
