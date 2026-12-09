package handlers

import (
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"
)

// @Summary	Health check
// @Tags		ops
// @Produce	json
// @Success	200	{object}	HealthStats
// @Failure	503	{object}	HealthStats
// @Router		/health [get]
func (h *Handler) HealthHandler(c *gin.Context) {
	stats, err := h.healthUC.GetHealth(c.Request.Context())
	if err != nil {
		slog.Warn("health check failed", "error", err)
		JSONStatus(c, http.StatusServiceUnavailable, stats)
		return
	}
	JSONStatus(c, http.StatusOK, stats)
}

type livezResponse struct {
	Status string `json:"status"`
}

// LivezHandler is the liveness check: 200 whenever the process can answer.
// It never touches the database, so a platform that restarts containers on
// failed liveness checks doesn't restart every instance during a short
// database outage. Use /health (which is 503 when the database is down) as
// the readiness or deploy health check.
//
//	@Summary	Liveness check
//	@Tags		ops
//	@Produce	json
//	@Success	200	{object}	livezResponse
//	@Router		/livez [get]
func (h *Handler) LivezHandler(c *gin.Context) {
	JSONStatus(c, http.StatusOK, livezResponse{Status: "alive"})
}
