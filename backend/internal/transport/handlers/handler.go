package handlers

import (
	"net/http"

	"backend/internal/infrastructure/ws"
	"backend/internal/usecase"
)

// Handler holds all use case dependencies for HTTP handlers.
type Handler struct {
	healthUC       usecase.HealthUseCase
	verifier       usecase.FirebaseTokenVerifier // nil disables auth (dev only)
	hub            *ws.Hub
	enqueuer       usecase.Enqueuer           // nil when REDIS_URL is not set
	queueUI        http.Handler               // nil disables /admin/queues route
	fcmSender      usecase.NotificationSender // nil when Firebase is not configured
	fcmTokenRepo   usecase.FCMTokenRepository // nil when Firebase is not configured
	emailSender    usecase.EmailSender        // nil when MAILJET_API_KEY is not set
	storageService usecase.StorageService     // nil when R2_ACCOUNT_ID is not set
	geoLocator     usecase.GeoLocator         // nil when geo client is not configured
	streamProducer usecase.StreamProducer     // nil when REDIS_URL is not set
	userRepo       usecase.UserRepository     // nil when not wired
	// emailPreview serves /dev/emails, debug mode only; nil disables it.
	emailPreview http.Handler
	// adminEmails may use /api/v1/admin (ADMIN_EMAILS); empty admits nobody.
	adminEmails []string
	// analytics records product events; nil means off (see events()).
	analytics usecase.Analytics
	// trustedProxies may report the client IP in X-Forwarded-For / X-Real-IP.
	// nil means middleware.PrivateNetworks; an empty slice trusts none.
	trustedProxies []string
}

// NewHandler constructs a Handler with all required use cases.
func NewHandler(
	healthUC usecase.HealthUseCase,
	verifier usecase.FirebaseTokenVerifier,
	hub *ws.Hub,
	enqueuer usecase.Enqueuer,
	queueUI http.Handler,
	fcmSender usecase.NotificationSender,
	fcmTokenRepo usecase.FCMTokenRepository,
	emailSender usecase.EmailSender,
	storageService usecase.StorageService,
	geoLocator usecase.GeoLocator,
	streamProducer usecase.StreamProducer,
	userRepo usecase.UserRepository,
) *Handler {
	return &Handler{
		healthUC:       healthUC,
		verifier:       verifier,
		hub:            hub,
		enqueuer:       enqueuer,
		queueUI:        queueUI,
		fcmSender:      fcmSender,
		fcmTokenRepo:   fcmTokenRepo,
		emailSender:    emailSender,
		storageService: storageService,
		geoLocator:     geoLocator,
		streamProducer: streamProducer,
		userRepo:       userRepo,
	}
}

// WithEmailPreview enables /dev/emails, the email template preview, in debug
// mode only.
func (h *Handler) WithEmailPreview(preview http.Handler) *Handler {
	h.emailPreview = preview
	return h
}

// WithAdminEmails sets who may use /api/v1/admin (see middleware.RequireAdmin).
func (h *Handler) WithAdminEmails(emails []string) *Handler {
	h.adminEmails = emails
	return h
}

// WithAnalytics sets where product events go (PostHog when configured).
func (h *Handler) WithAnalytics(a usecase.Analytics) *Handler {
	h.analytics = a
	return h
}

// events returns the analytics sink, or a no-op when none is set.
func (h *Handler) events() usecase.Analytics {
	if h.analytics == nil {
		return usecase.NoAnalytics{}
	}
	return h.analytics
}

// WithTrustedProxies sets which peers (IPs or CIDRs) may report the client IP
// through forwarding headers. nil keeps the private-network default; an empty
// slice trusts no proxy, so the TCP peer address is always the client.
func (h *Handler) WithTrustedProxies(proxies []string) *Handler {
	h.trustedProxies = proxies
	return h
}
