package handlers

import (
	"log/slog"
	"net/http"
	"net/http/pprof"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	_ "backend/docs/swagger"
	"backend/internal/transport/middleware"
)

// RegisterRoutes creates the Gin engine, applies middleware, and registers all routes.
// rps and burst configure IP-based rate limiting; pass rps<=0 to disable.
// sentryOpts configures Sentry error tracking and tracing; an empty DSN disables it.
// allowedOrigins is the list of CORS allowed origins; defaults to localhost:3000 when empty.
// Firebase auth is read from h.verifier; nil disables auth (dev only).
func (h *Handler) RegisterRoutes(rps float64, burst int, sentryOpts middleware.SentryOptions, allowedOrigins []string) http.Handler {
	r := gin.New()

	// Gin trusts every peer's X-Forwarded-For by default, which would let any
	// client choose its own IP (and so its own rate-limit bucket). Trust only
	// the configured proxies; c.ClientIP() falls back to the TCP peer.
	trusted := h.trustedProxies
	if trusted == nil {
		trusted = middleware.PrivateNetworks
	}
	if err := r.SetTrustedProxies(trusted); err != nil {
		// validateConfig rejects bad entries at startup; this is a backstop.
		slog.Error("routes: invalid trusted proxies, trusting none", "error", err)
		_ = r.SetTrustedProxies(nil)
	}

	// Order matters: a middleware registered later runs inside the earlier ones.
	// gin.Recovery must wrap Sentry, so Sentry sees a handler panic first,
	// reports it, re-panics (Repanic: true), and Recovery then writes the 500.
	r.Use(middleware.RequestID())

	// Use Gin's colorful logger locally; structured slog logger in staging/production.
	if gin.Mode() == gin.DebugMode {
		r.Use(gin.Recovery(), gin.Logger())
	} else {
		r.Use(gin.Recovery(), middleware.Logger())
	}

	r.Use(middleware.SentryMiddleware(sentryOpts))
	r.Use(middleware.PanicStatus())

	r.Use(middleware.PrometheusMiddleware())
	r.Use(middleware.RateLimit(rps, burst))

	r.Use(cors.New(cors.Config{
		AllowOrigins: allowedOrigins,
		AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"},
		// sentry-trace and baggage carry the web app's Sentry trace into the API.
		AllowHeaders:     []string{"Accept", "Authorization", "Content-Type", "sentry-trace", "baggage"},
		AllowCredentials: true,
	}))

	r.GET("/", h.HelloWorldHandler)
	r.GET("/health", h.HealthHandler)
	r.GET("/livez", h.LivezHandler)
	r.GET("/ws", h.WsHandler)

	// In staging/production, restrict /metrics to loopback and RFC 1918 addresses
	// so Prometheus can scrape from the internal network but external clients cannot.
	if gin.Mode() == gin.ReleaseMode {
		r.GET("/metrics", middleware.LocalNetworkOnly(), gin.WrapH(promhttp.Handler()))
	} else {
		r.GET("/metrics", gin.WrapH(promhttp.Handler()))
	}

	r.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	// /debug/pprof — always restricted to loopback / RFC 1918 (never public).
	debug := r.Group("/debug/pprof", middleware.LocalNetworkOnly())
	{
		debug.GET("/", gin.WrapF(pprof.Index))
		debug.GET("/cmdline", gin.WrapF(pprof.Cmdline))
		debug.GET("/profile", gin.WrapF(pprof.Profile))
		debug.GET("/symbol", gin.WrapF(pprof.Symbol))
		debug.POST("/symbol", gin.WrapF(pprof.Symbol))
		debug.GET("/trace", gin.WrapF(pprof.Trace))
		debug.GET("/:profile", gin.WrapF(pprof.Index))
	}

	// Asynqmon job-monitoring UI — debug/local only.
	if gin.Mode() == gin.DebugMode && h.queueUI != nil {
		r.GET("/admin/queues", gin.WrapH(h.queueUI))
		r.Any("/admin/queues/*path", gin.WrapH(h.queueUI))
	}

	// Email template preview — debug/local only (backend/docs/email.md).
	if gin.Mode() == gin.DebugMode && h.emailPreview != nil {
		r.GET("/dev/emails", gin.WrapH(h.emailPreview))
		r.GET("/dev/emails/*path", gin.WrapH(h.emailPreview))
	}

	api := r.Group("/api/v1")
	if h.verifier != nil {
		api.Use(middleware.FirebaseAuth(h.verifier))
	}
	if h.geoLocator != nil {
		api.Use(middleware.GeoFromRequest(h.geoLocator))
	}
	api.GET("/me", h.MeHandler)
	if h.userRepo != nil {
		api.POST("/me", h.CreateMeHandler)
		api.PATCH("/me", h.UpdateMeHandler)
		api.DELETE("/me", h.DeleteMeHandler)
	}

	if h.fcmTokenRepo != nil {
		api.POST("/fcm/register", h.RegisterFCMToken)
		api.DELETE("/fcm/unregister", h.UnregisterFCMToken)
	}

	if h.storageService != nil {
		api.POST("/storage/presign", h.PresignHandler)
		api.DELETE("/storage/:key", h.DeleteObjectHandler)
	}

	// Admin routes: signed-in users whose verified email is on ADMIN_EMAILS.
	// Only when auth is on — without a verifier nobody could be checked.
	if h.verifier != nil {
		admin := api.Group("/admin", middleware.RequireAdmin(h.adminEmails))
		admin.GET("/me", h.AdminMeHandler)
	}

	return r
}
